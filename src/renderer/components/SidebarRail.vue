<script setup lang="ts">
import { useI18n } from 'vue-i18n';

import AudioRecorder from '@/renderer/components/AudioRecorder.vue';
import IconDoorOpen from '@/renderer/components/icons/IconDoorOpen.vue';
import IconFilePlus from '@/renderer/components/icons/IconFilePlus.vue';
import IconFolderPlus from '@/renderer/components/icons/IconFolderPlus.vue';
import IconLanguage from '@/renderer/components/icons/IconLanguage.vue';
import IconLightbulb from '@/renderer/components/icons/IconLightbulb.vue';
import IconPalette from '@/renderer/components/icons/IconPalette.vue';
import IconPenTool from '@/renderer/components/icons/IconPenTool.vue';
import IconSearch from '@/renderer/components/icons/IconSearch.vue';
import IconStar from '@/renderer/components/icons/IconStar.vue';
import type { ExplorerView, SidePanel } from '@/renderer/types/panels';

type Props = {
    currentFolder: string | null;
    explorerView: ExplorerView;
    openPanel: SidePanel | null;
};

defineProps<Props>();

const emit = defineEmits<{
    changeFolder: [];
    createNewFile: [];
    createNewFolder: [];
    createNewDrawing: [];
    recordingSaved: [filePath: string];
    toggleExplorerView: [view: ExplorerView];
    togglePanel: [panel: SidePanel];
}>();

const { t } = useI18n();
</script>

<template>
    <div class="left-column stack">
        <nav
            class="sidebar-menu stack"
            :aria-label="t('app.main_navigation')">
            <!-- Workspace pill -->
            <div class="menu-pill well stack">
                <button
                    class="icon-btn icon-btn-lg icon-btn-toggle"
                    :aria-label="t('app.change_folder')"
                    @click="emit('changeFolder')">
                    <IconDoorOpen
                        width="14"
                        height="14" />
                </button>
            </div>

            <!-- Create actions pill -->
            <div class="menu-pill well stack">
                <button
                    class="icon-btn icon-btn-lg icon-btn-toggle"
                    :aria-label="t('app.create_new_note')"
                    @click="emit('createNewFile')">
                    <IconFilePlus
                        width="14"
                        height="14" />
                </button>
                <button
                    class="icon-btn icon-btn-lg icon-btn-toggle"
                    :aria-label="t('app.create_new_folder')"
                    @click="emit('createNewFolder')">
                    <IconFolderPlus
                        width="14"
                        height="14" />
                </button>
            </div>

            <!-- Tools pill -->
            <div class="menu-pill well stack">
                <button
                    class="icon-btn icon-btn-lg icon-btn-toggle"
                    :class="{ active: explorerView === 'search' }"
                    :aria-label="t('app.search_files')"
                    :aria-pressed="explorerView === 'search'"
                    @click="emit('toggleExplorerView', 'search')">
                    <IconSearch
                        width="14"
                        height="14" />
                </button>
                <button
                    class="icon-btn icon-btn-lg icon-btn-toggle"
                    :class="{ active: explorerView === 'bookmarks' }"
                    :aria-label="t('app.view_bookmarks')"
                    :aria-pressed="explorerView === 'bookmarks'"
                    @click="emit('toggleExplorerView', 'bookmarks')">
                    <IconStar
                        width="14"
                        height="14" />
                </button>
                <button
                    class="icon-btn icon-btn-lg icon-btn-toggle"
                    :aria-label="t('app.create_new_drawing')"
                    @click="emit('createNewDrawing')">
                    <IconPenTool
                        width="14"
                        height="14" />
                </button>
                <AudioRecorder
                    :current-folder="currentFolder"
                    :aria-label="t('app.audio_recorder')"
                    @recording-saved="emit('recordingSaved', $event)" />
            </div>

            <!-- Bottom pill: AI + Theme -->
            <div class="menu-spacer"></div>
            <div class="menu-pill well stack">
                <button
                    class="icon-btn icon-btn-lg icon-btn-toggle"
                    :class="{ active: openPanel === 'ai' }"
                    :aria-label="t('app.ai_assistant')"
                    :aria-pressed="openPanel === 'ai'"
                    @click="emit('togglePanel', 'ai')">
                    <IconLightbulb
                        width="14"
                        height="14" />
                </button>
                <button
                    class="icon-btn icon-btn-lg icon-btn-toggle"
                    :class="{ active: openPanel === 'theme' }"
                    :aria-label="t('app.theme_selector')"
                    :aria-pressed="openPanel === 'theme'"
                    @click="emit('togglePanel', 'theme')">
                    <IconPalette
                        width="14"
                        height="14" />
                </button>
                <button
                    class="icon-btn icon-btn-lg icon-btn-toggle"
                    :class="{ active: openPanel === 'language' }"
                    :aria-label="t('app.language_selector')"
                    :aria-pressed="openPanel === 'language'"
                    @click="emit('togglePanel', 'language')">
                    <IconLanguage
                        width="14"
                        height="14" />
                </button>
            </div>
        </nav>
    </div>
</template>

<style scoped lang="scss">
// –– Rail ––––––––––––––––––––

.left-column {
    flex-shrink: 0;
}

// The rail scrolls when its pills outgrow the window height, which is the only
// reason it is a column in its own right rather than part of `.left-column`.
.sidebar-menu {
    flex: 1;
    align-items: center;
    gap: $space-2;
    padding: $space-2 $space-1;
    overflow-y: auto;
}

// A group of rail buttons that belong together, on a `.well` of its own — blurred, because the
// rail's pills are the one place this surface floats over content.
.menu-pill {
    align-items: center;
    gap: $space-0;
    padding: $space-0;
    border-color: color-mix(in srgb, $border-color 20%, transparent);
    border-radius: $border-radius-xl;
    backdrop-filter: blur($backdrop-blur-sm);
}

// What holds the bottom pill against the bottom of the rail.
.menu-spacer {
    flex: 1;
}
</style>
