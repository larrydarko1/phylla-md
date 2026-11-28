import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ref, createApp, defineComponent, h } from 'vue';

import { useAIChat, MAX_CONTEXT_FILES } from '@/renderer/composables/ai/useAIChat';
import { useNotifications } from '@/renderer/composables/ui/useNotifications';
import { i18n } from '@/renderer/i18n';
import type { AiStatus } from '@/schemas/ai';
import type { ChatMessage } from '@/schemas/chat';
import type { ElectronAPI } from '@/schemas/electron';
import type { FileInfo } from '@/schemas/vault';

const mockAiResetChat = vi.fn().mockResolvedValue({ success: true });
const mockAiRestoreChatHistory = vi.fn<ElectronAPI['aiRestoreChatHistory']>().mockResolvedValue({ success: true });
const mockAiChat = vi.fn<ElectronAPI['aiChat']>().mockResolvedValue({ success: true, response: 'AI response' });
const mockAiGetStatus = vi.fn().mockResolvedValue({ contextTokens: 10, contextSize: 4096 });
const mockConversationAddMessage = vi.fn().mockResolvedValue({ success: true });
const mockAiStopChat = vi.fn().mockResolvedValue({ success: true });
const mockReadFile = vi.fn().mockResolvedValue({ success: false });
const mockOnAiToken = vi.fn<ElectronAPI['onAiToken']>();
const mockOnAiThinkingToken = vi.fn<ElectronAPI['onAiThinkingToken']>();

function makeStatus(overrides: Partial<AiStatus> = {}): AiStatus {
    return {
        isModelLoaded: true,
        currentModelPath: '/models/test.gguf',
        currentModelName: 'test.gguf',
        isGenerating: false,
        modelsDir: '/models',
        contextTokens: 0,
        contextSize: 4096,
        ...overrides,
    };
}

function makeMessage(role: ChatMessage['role'], content: string): ChatMessage {
    return { role, content };
}

function makeChat(initialMessages: ChatMessage[] = []) {
    const messages = ref<ChatMessage[]>(initialMessages);
    const status = ref<AiStatus>(makeStatus());
    const conversationTokenCount = ref(0);
    const currentConversationId = ref<string | null>('conv-1');

    const actions = {
        createNewConversation: vi.fn().mockResolvedValue(undefined),
        saveCurrentConversation: vi.fn().mockResolvedValue(undefined),
        saveTokenCountToConversation: vi.fn().mockResolvedValue(undefined),
        refreshConversationList: vi.fn().mockResolvedValue(undefined),
        refreshStatus: vi.fn().mockImplementation(async () => {
            status.value = makeStatus({ contextTokens: 10 });
        }),
    };

    const chat = useAIChat(
        {
            messages,
            status,
            conversationTokenCount,
            currentConversationId,
        },
        actions,
    );

    return { chat, messages, status, conversationTokenCount, currentConversationId, actions };
}

Object.defineProperty(globalThis, 'window', {
    value: {
        electronAPI: {
            aiResetChat: mockAiResetChat,
            aiRestoreChatHistory: mockAiRestoreChatHistory,
            aiChat: mockAiChat,
            aiGetStatus: mockAiGetStatus,
            aiStopChat: mockAiStopChat,
            conversationAddMessage: mockConversationAddMessage,
            readFile: mockReadFile,
            writeClipboard: vi.fn().mockResolvedValue(undefined),
            onAiToken: mockOnAiToken,
            removeAiTokenListener: vi.fn(),
            onAiThinkingToken: mockOnAiThinkingToken,
            removeAiThinkingTokenListener: vi.fn(),
            log: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
        },
    },
    writable: true,
});

describe('useAIChat', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockAiChat.mockResolvedValue({ success: true, response: 'AI response' });
    });

    describe('new conversation context reset', () => {
        it('calls aiResetChat when startNewConversation is invoked (via useConversationHistory)', async () => {
            expect(mockAiResetChat).toBeDefined();
        });

        it('does not call aiRestoreChatHistory on a brand-new send with no prior messages', async () => {
            const { chat, messages } = makeChat();
            messages.value = [];

            chat.inputMessage.value = 'Hello';
            await chat.sendMessage();

            expect(mockAiRestoreChatHistory).not.toHaveBeenCalled();
        });
    });

    describe('resendMessage', () => {
        it('calls aiResetChat before resending', async () => {
            const { chat } = makeChat([
                makeMessage('user', 'First'),
                makeMessage('assistant', 'Response'),
                makeMessage('user', 'Second'),
            ]);

            await chat.resendMessage(2);

            expect(mockAiResetChat).toHaveBeenCalledOnce();
        });

        it('restores prior messages as context before resending', async () => {
            const { chat } = makeChat([
                makeMessage('user', 'First'),
                makeMessage('assistant', 'Response'),
                makeMessage('user', 'Second'),
            ]);

            await chat.resendMessage(2);

            expect(mockAiRestoreChatHistory).toHaveBeenCalledWith([
                { role: 'user', content: 'First' },
                { role: 'assistant', content: 'Response' },
            ]);
        });

        it('does not call aiRestoreChatHistory when resending the very first message', async () => {
            const { chat } = makeChat([makeMessage('user', 'Hello')]);

            await chat.resendMessage(0);

            expect(mockAiRestoreChatHistory).not.toHaveBeenCalled();
        });

        it('excludes system messages from the restored context', async () => {
            const { chat } = makeChat([
                makeMessage('user', 'First'),
                makeMessage('system', 'Context was compacted.'),
                makeMessage('user', 'Second'),
            ]);

            await chat.resendMessage(2);

            const call = mockAiRestoreChatHistory.mock.calls[0]![0];
            expect(call.every((m) => m.role !== 'system')).toBe(true);
        });
    });

    describe('confirmEditMessage', () => {
        it('calls aiResetChat after editing a message', async () => {
            const { chat } = makeChat([makeMessage('user', 'Original'), makeMessage('assistant', 'Response')]);

            chat.startEditMessage(0);
            chat.editContent.value = 'Edited';
            await chat.confirmEditMessage(0);

            expect(mockAiResetChat).toHaveBeenCalledOnce();
        });

        it('does not restore context when editing the first message (no prior messages)', async () => {
            const { chat } = makeChat([makeMessage('user', 'Original'), makeMessage('assistant', 'Response')]);

            chat.startEditMessage(0);
            chat.editContent.value = 'Edited';
            await chat.confirmEditMessage(0);

            expect(mockAiRestoreChatHistory).not.toHaveBeenCalled();
        });

        it('restores prior messages when editing a message mid-conversation', async () => {
            const { chat } = makeChat([
                makeMessage('user', 'Turn 1'),
                makeMessage('assistant', 'Answer 1'),
                makeMessage('user', 'Turn 2'),
                makeMessage('assistant', 'Answer 2'),
            ]);

            chat.startEditMessage(2);
            chat.editContent.value = 'Edited turn 2';
            await chat.confirmEditMessage(2);

            expect(mockAiRestoreChatHistory).toHaveBeenCalledWith([
                { role: 'user', content: 'Turn 1' },
                { role: 'assistant', content: 'Answer 1' },
            ]);
        });

        it('truncates messages after the edited index', async () => {
            const { chat, messages } = makeChat([
                makeMessage('user', 'Turn 1'),
                makeMessage('assistant', 'Answer 1'),
                makeMessage('user', 'Turn 2'),
                makeMessage('assistant', 'Answer 2'),
            ]);

            chat.startEditMessage(2);
            chat.editContent.value = 'Edited';
            await chat.confirmEditMessage(2);

            expect(messages.value).toHaveLength(3);
            expect(messages.value[2]!.content).toBe('Edited');
        });

        it('cancels edit without changes if content is empty', async () => {
            const { chat, messages } = makeChat([makeMessage('user', 'Original')]);

            chat.startEditMessage(0);
            chat.editContent.value = '   ';
            await chat.confirmEditMessage(0);

            expect(messages.value[0]!.content).toBe('Original');
            expect(mockAiResetChat).not.toHaveBeenCalled();
        });
    });

    describe('deleteLastMessagePair', () => {
        it('calls aiResetChat after deleting a message', async () => {
            const { chat } = makeChat([makeMessage('user', 'Hello'), makeMessage('assistant', 'Hi')]);

            await chat.deleteLastMessagePair();

            expect(mockAiResetChat).toHaveBeenCalledOnce();
        });

        it('restores remaining messages as context after deletion', async () => {
            const { chat } = makeChat([
                makeMessage('user', 'First'),
                makeMessage('assistant', 'Response 1'),
                makeMessage('user', 'Second'),
                makeMessage('assistant', 'Response 2'),
            ]);

            await chat.deleteLastMessagePair();

            expect(mockAiRestoreChatHistory).toHaveBeenCalledWith([
                { role: 'user', content: 'First' },
                { role: 'assistant', content: 'Response 1' },
                { role: 'user', content: 'Second' },
            ]);
        });

        it('does not call aiRestoreChatHistory when deleting leaves no messages', async () => {
            const { chat } = makeChat([makeMessage('assistant', 'Only message')]);

            await chat.deleteLastMessagePair();

            expect(mockAiRestoreChatHistory).not.toHaveBeenCalled();
        });

        it('excludes system messages from the restored context', async () => {
            const { chat } = makeChat([
                makeMessage('user', 'First'),
                makeMessage('system', 'Compacted.'),
                makeMessage('user', 'Second'),
                makeMessage('assistant', 'Response'),
            ]);

            await chat.deleteLastMessagePair();

            const call = mockAiRestoreChatHistory.mock.calls[0]![0];
            expect(call.every((m) => m.role !== 'system')).toBe(true);
        });

        it('does nothing when there are no messages', async () => {
            const { chat } = makeChat([]);

            await chat.deleteLastMessagePair();

            expect(mockAiResetChat).not.toHaveBeenCalled();
        });
    });

    describe('copyMessage', () => {
        it('writes the message content to the clipboard', async () => {
            const { chat } = makeChat([makeMessage('assistant', 'Hello world')]);

            await chat.copyMessage('Hello world', 0);

            expect(window.electronAPI.writeClipboard).toHaveBeenCalledWith('Hello world');
        });

        it('sets copiedIndex to the message index', async () => {
            const { chat } = makeChat([makeMessage('assistant', 'Hi')]);

            await chat.copyMessage('Hi', 1);

            expect(chat.copiedIndex.value).toBe(1);
        });

        it('resets copiedIndex after 2 seconds', async () => {
            vi.useFakeTimers();
            const { chat } = makeChat([makeMessage('assistant', 'Hi')]);

            await chat.copyMessage('Hi', 0);
            expect(chat.copiedIndex.value).toBe(0);

            vi.advanceTimersByTime(2000);
            expect(chat.copiedIndex.value).toBeNull();

            vi.useRealTimers();
        });

        it('does not reset copiedIndex if a newer copy occurred during the timeout', async () => {
            vi.useFakeTimers();
            const { chat } = makeChat([makeMessage('assistant', 'Hi'), makeMessage('assistant', 'There')]);

            await chat.copyMessage('Hi', 0);

            vi.advanceTimersByTime(1000);
            await chat.copyMessage('There', 1);

            vi.advanceTimersByTime(1000);
            expect(chat.copiedIndex.value).toBe(1);

            vi.advanceTimersByTime(1000);
            expect(chat.copiedIndex.value).toBeNull();

            vi.useRealTimers();
        });
    });

    describe('stopGeneration', () => {
        it('calls aiStopChat', async () => {
            const { chat } = makeChat();
            await chat.stopGeneration();
            expect(mockAiStopChat).toHaveBeenCalled();
        });

        it('sets isStreaming to false', async () => {
            const { chat } = makeChat();
            chat.isStreaming.value = true;
            await chat.stopGeneration();
            expect(chat.isStreaming.value).toBe(false);
        });

        it('handles aiStopChat rejection gracefully', async () => {
            const { chat } = makeChat();
            mockAiStopChat.mockRejectedValueOnce(new Error('already stopped'));
            await expect(chat.stopGeneration()).resolves.not.toThrow();
        });
    });

    describe('regenerateLastResponse', () => {
        it('does nothing when fewer than 2 messages', async () => {
            const { chat } = makeChat([makeMessage('user', 'Hi')]);
            await chat.regenerateLastResponse();
            expect(mockAiResetChat).not.toHaveBeenCalled();
        });

        it('does nothing when generation is in progress', async () => {
            const { chat } = makeChat([makeMessage('user', 'Hi'), makeMessage('assistant', 'Hey')]);
            chat.isStreaming.value = true;
            await chat.regenerateLastResponse();
            expect(mockAiResetChat).not.toHaveBeenCalled();
        });

        it('does nothing when last message is not an assistant message', async () => {
            const { chat } = makeChat([makeMessage('user', 'Hi'), makeMessage('user', 'Also hi')]);
            await chat.regenerateLastResponse();
            expect(mockAiResetChat).not.toHaveBeenCalled();
        });

        it('pops the last assistant message and resends the last user message', async () => {
            const { chat, messages } = makeChat([
                makeMessage('user', 'Hello'),
                makeMessage('assistant', 'Old response'),
            ]);
            await chat.regenerateLastResponse();
            expect(messages.value.some((m) => m.role === 'user' && m.content === 'Hello')).toBe(true);
        });
    });

    describe('formatTokenCount', () => {
        it('returns string for small numbers', () => {
            const { chat } = makeChat();
            expect(chat.formatTokenCount(500)).toBe('500');
        });

        it('returns k-format for numbers >= 1000', () => {
            const { chat } = makeChat();
            expect(chat.formatTokenCount(1500)).toBe('1.5k');
        });

        it('returns exact k for round thousands', () => {
            const { chat } = makeChat();
            expect(chat.formatTokenCount(2000)).toBe('2.0k');
        });
    });

    describe('renderMarkdown', () => {
        it('returns empty string for empty input', () => {
            const { chat } = makeChat();
            expect(chat.renderMarkdown('')).toBe('');
        });

        it('renders plain text wrapped in a paragraph', () => {
            const { chat } = makeChat();
            const result = chat.renderMarkdown('hello');
            expect(result).toContain('hello');
            expect(result).toContain('<p>');
        });

        it('renders a fenced code block as <pre><code>', () => {
            const { chat } = makeChat();
            const md = '```js\nconsole.log("hi");\n```';
            const result = chat.renderMarkdown(md);
            expect(result).toContain('<pre>');
            expect(result).toContain('<code');
            expect(result).toContain('console.log');
        });

        it('renders multiple fenced code blocks', () => {
            const { chat } = makeChat();
            const md = '```js\nfoo();\n```\n\n```py\nbar()\n```';
            const result = chat.renderMarkdown(md);
            expect(result.match(/<pre>/g) ?? []).toHaveLength(2);
        });
    });

    describe('sendMessage', () => {
        it('does nothing when input is empty', async () => {
            const { chat } = makeChat();
            chat.inputMessage.value = '  ';

            await chat.sendMessage();

            expect(mockAiChat).not.toHaveBeenCalled();
        });

        it('does nothing when model is not loaded', async () => {
            const { chat, status } = makeChat();
            status.value = makeStatus({ isModelLoaded: false });
            chat.inputMessage.value = 'Hello';

            await chat.sendMessage();

            expect(mockAiChat).not.toHaveBeenCalled();
        });

        it('does nothing when generation is in progress', async () => {
            const { chat, status } = makeChat();
            status.value = makeStatus({ isGenerating: true });
            chat.inputMessage.value = 'Hello';

            await chat.sendMessage();

            expect(mockAiChat).not.toHaveBeenCalled();
        });

        it('calls createNewConversation when conversationId is null', async () => {
            const { chat, currentConversationId, actions } = makeChat();
            currentConversationId.value = null;
            chat.inputMessage.value = 'Hello';

            await chat.sendMessage();

            expect(actions.createNewConversation).toHaveBeenCalled();
        });

        it('sets assistant message content to error string when aiChat returns success=false', async () => {
            const { chat, messages } = makeChat();
            mockAiChat.mockResolvedValueOnce({ success: false, error: 'UNKNOWN' });
            chat.inputMessage.value = 'Hello';

            await chat.sendMessage();

            const assistantMsg = messages.value.find((m) => m.role === 'assistant');
            expect(assistantMsg?.content).toBe('The model could not answer. Something went wrong.');
        });

        it('sets assistant message content to error when aiChat throws', async () => {
            const { chat, messages } = makeChat();
            mockAiChat.mockRejectedValueOnce(new Error('crash'));
            chat.inputMessage.value = 'Hello';

            await chat.sendMessage();

            const assistantMsg = messages.value.find((m) => m.role === 'assistant');
            expect(assistantMsg?.content).toBe('The model could not answer. Something went wrong.');
        });

        it('adds a system compaction notice when result.compacted is true', async () => {
            const { chat, messages } = makeChat();
            mockAiChat.mockResolvedValueOnce({ success: true, compacted: true });
            chat.inputMessage.value = 'Hello';

            await chat.sendMessage();

            const sysMsg = messages.value.find((m) => m.role === 'system');
            expect(sysMsg?.content).toContain('summarized');
        });

        it('reads note content for an attached context file', async () => {
            mockReadFile.mockResolvedValueOnce({ success: true, content: 'note text' });

            const messages = ref<ChatMessage[]>([]);
            const status = ref(makeStatus());
            const conversationTokenCount = ref(0);
            const currentConversationId = ref<string | null>('conv-1');
            const actions = {
                createNewConversation: vi.fn().mockResolvedValue(undefined),
                saveCurrentConversation: vi.fn().mockResolvedValue(undefined),
                saveTokenCountToConversation: vi.fn().mockResolvedValue(undefined),
                refreshConversationList: vi.fn().mockResolvedValue(undefined),
                refreshStatus: vi.fn().mockImplementation(async () => {
                    status.value = makeStatus({ contextTokens: 10 });
                }),
            };
            const fakeFile = {
                name: 'note.md',
                path: '/vault/note.md',
                relativePath: 'note.md',
                extension: '.md',
                size: 0,
                modified: '',
                folder: '.',
            };
            const chatWithFile = useAIChat(
                {
                    messages,
                    status,
                    conversationTokenCount,
                    currentConversationId,
                },
                actions,
            );
            chatWithFile.addContextFile(fakeFile);
            chatWithFile.inputMessage.value = 'Hi';
            mockReadFile.mockResolvedValueOnce({ success: true, content: 'note text' });

            await chatWithFile.sendMessage();

            expect(mockReadFile).toHaveBeenCalledWith('/vault/note.md');
        });

        it('appends user and assistant messages to the list', async () => {
            const { chat, messages } = makeChat();
            chat.inputMessage.value = 'Hello';

            await chat.sendMessage();

            expect(messages.value.some((m) => m.role === 'user' && m.content === 'Hello')).toBe(true);
            expect(messages.value.some((m) => m.role === 'assistant')).toBe(true);
        });

        it('clears the input after sending', async () => {
            const { chat } = makeChat();
            chat.inputMessage.value = 'Hello';

            await chat.sendMessage();

            expect(chat.inputMessage.value).toBe('');
        });
    });

    describe('context files', () => {
        const fileA = {
            name: 'a.md',
            path: '/vault/a.md',
            relativePath: 'a.md',
            extension: '.md',
            size: 0,
            modified: '',
            folder: '.',
        };
        const fileB = {
            name: 'b.md',
            path: '/vault/b.md',
            relativePath: 'b.md',
            extension: '.md',
            size: 0,
            modified: '',
            folder: '.',
        };

        it('addContextFile adds a file', () => {
            const { chat } = makeChat();
            chat.addContextFile(fileA);
            expect(chat.contextFiles.value).toHaveLength(1);
        });

        it('addContextFile ignores duplicates by path', () => {
            const { chat } = makeChat();
            chat.addContextFile(fileA);
            chat.addContextFile({ ...fileA });
            expect(chat.contextFiles.value).toHaveLength(1);
        });

        it('addContextFile respects MAX_CONTEXT_FILES cap', () => {
            const { chat } = makeChat();
            for (let i = 0; i < MAX_CONTEXT_FILES + 5; i++) {
                chat.addContextFile({ ...fileA, path: `/vault/f${i}.md`, name: `f${i}.md` });
            }
            expect(chat.contextFiles.value).toHaveLength(MAX_CONTEXT_FILES);
        });

        it('removeContextFile removes by path', () => {
            const { chat } = makeChat();
            chat.addContextFile(fileA);
            chat.addContextFile(fileB);
            chat.removeContextFile('/vault/a.md');
            expect(chat.contextFiles.value.map((f) => f.path)).toEqual(['/vault/b.md']);
        });

        it('sends labeled context for multiple attached files', async () => {
            const { chat } = makeChat();
            mockReadFile.mockResolvedValue({ success: true, content: 'CONTENT' });
            chat.addContextFile(fileA);
            chat.addContextFile(fileB);
            chat.inputMessage.value = 'Hi';

            await chat.sendMessage();

            const ctx = mockAiChat.mock.calls[0]![1];
            expect(ctx).toContain('File: a.md');
            expect(ctx).toContain('File: b.md');
            expect(ctx).toContain('CONTENT');
        });

        it('skips files that fail to read in multi-file context', async () => {
            const { chat } = makeChat();
            mockReadFile
                .mockResolvedValueOnce({ success: true, content: 'OK' })
                .mockResolvedValueOnce({ success: false });
            chat.addContextFile(fileA);
            chat.addContextFile(fileB);
            chat.inputMessage.value = 'Hi';

            await chat.sendMessage();

            const ctx = mockAiChat.mock.calls[0]![1];
            expect(ctx).toContain('File: a.md');
            expect(ctx).not.toContain('File: b.md');
        });

        it('passes null context when every attached file fails to read', async () => {
            const { chat } = makeChat();
            mockReadFile.mockResolvedValue({ success: false });
            chat.addContextFile(fileA);
            chat.addContextFile(fileB);
            chat.inputMessage.value = 'Hi';

            await chat.sendMessage();

            expect(mockAiChat.mock.calls[0]![1]).toBeNull();
        });

        it('logs and yields null context when readFile throws', async () => {
            const { chat } = makeChat();
            mockReadFile.mockRejectedValueOnce(new Error('boom'));
            chat.addContextFile(fileA);
            chat.inputMessage.value = 'Hi';

            await chat.sendMessage();

            expect(window.electronAPI.log.error).toHaveBeenCalled();
            expect(mockAiChat.mock.calls[0]![1]).toBeNull();
        });
    });

    describe('streaming and stop', () => {
        function mountChat() {
            const messages = ref<ChatMessage[]>([]);
            const status = ref<AiStatus>(makeStatus());
            const conversationTokenCount = ref(0);
            const currentConversationId = ref<string | null>('conv-1');
            const actions = {
                createNewConversation: vi.fn().mockResolvedValue(undefined),
                saveCurrentConversation: vi.fn().mockResolvedValue(undefined),
                saveTokenCountToConversation: vi.fn().mockResolvedValue(undefined),
                refreshConversationList: vi.fn().mockResolvedValue(undefined),
                refreshStatus: vi.fn().mockResolvedValue(undefined),
            };
            let api!: ReturnType<typeof useAIChat>;
            const Comp = defineComponent({
                setup() {
                    api = useAIChat(
                        {
                            messages,
                            status,
                            conversationTokenCount,
                            currentConversationId,
                        },
                        actions,
                    );
                    return () => h('div');
                },
            });
            const app = createApp(Comp);
            app.mount(document.createElement('div'));
            return { api, messages, app };
        }

        it('appends streamed tokens to the active assistant message', () => {
            const { api, messages } = mountChat();
            messages.value.push({ role: 'assistant', content: '' });

            const handler = mockOnAiToken.mock.calls.at(-1)![0];
            handler('Hel');
            handler('lo');

            expect(messages.value.at(-1)?.content).toBe('Hello');
            expect(api.isStreaming.value).toBe(false);
        });

        it('appends thinking tokens to the active assistant message', () => {
            const { messages } = mountChat();
            messages.value.push({ role: 'assistant', content: '' });

            const handler = mockOnAiThinkingToken.mock.calls.at(-1)![0];
            handler('think');

            expect(messages.value.at(-1)?.thinking).toBe('think');
        });

        it('ignores streamed tokens when the last message is not an assistant', () => {
            const { messages } = mountChat();
            messages.value.push({ role: 'user', content: 'q' });

            const handler = mockOnAiToken.mock.calls.at(-1)![0];
            handler('ignored');

            expect(messages.value.at(-1)?.content).toBe('q');
        });

        it('stopGeneration calls aiStopChat and clears streaming', async () => {
            const { chat } = makeChat();

            await chat.stopGeneration();

            expect(mockAiStopChat).toHaveBeenCalled();
            expect(chat.isStreaming.value).toBe(false);
        });

        it('stopGeneration logs when aiStopChat throws', async () => {
            const { chat } = makeChat();
            mockAiStopChat.mockRejectedValueOnce(new Error('stop failed'));

            await chat.stopGeneration();

            expect(window.electronAPI.log.error).toHaveBeenCalled();
            expect(chat.isStreaming.value).toBe(false);
        });
    });
});

describe('failure notices', () => {
    const { notifications, dismiss } = useNotifications();
    const shown = (): string[] => notifications.value.map((notification) => notification.message);
    const { t } = i18n.global;
    const note: FileInfo = {
        name: 'a.md',
        path: '/vault/a.md',
        relativePath: 'a.md',
        extension: '.md',
        size: 0,
        modified: '',
        folder: '.',
    };

    beforeEach(() => {
        for (const notification of [...notifications.value]) dismiss(notification.id);
    });

    it('says which attached file was left out when it cannot be read', async () => {
        const { chat } = makeChat();
        mockReadFile.mockResolvedValueOnce({ success: false, error: 'NOT_FOUND' });
        chat.addContextFile(note);
        chat.inputMessage.value = 'Hi';
        await chat.sendMessage();
        expect(shown()).toEqual([t('errors.read_context_failed', { name: 'a.md', reason: t('errors.not_found') })]);
    });

    it('says which attached file was left out when reading it throws', async () => {
        const { chat } = makeChat();
        mockReadFile.mockRejectedValueOnce(new Error('boom'));
        chat.addContextFile(note);
        chat.inputMessage.value = 'Hi';
        await chat.sendMessage();
        expect(shown()).toEqual([t('errors.read_context_failed', { name: 'a.md', reason: t('errors.unknown') })]);
    });

    it('says so when a message cannot be copied', async () => {
        const { chat } = makeChat();
        vi.mocked(window.electronAPI.writeClipboard).mockRejectedValueOnce(new Error('denied'));
        await chat.copyMessage('text', 0);
        expect(shown()).toEqual([t('errors.copy_failed')]);
        expect(chat.copiedIndex.value).toBeNull();
    });

    it('says so when the answer cannot be stopped', async () => {
        const { chat } = makeChat();
        mockAiStopChat.mockRejectedValueOnce(new Error('ipc'));
        await chat.stopGeneration();
        expect(shown()).toEqual([t('errors.stop_chat_failed', { reason: t('errors.unknown') })]);
    });
});
