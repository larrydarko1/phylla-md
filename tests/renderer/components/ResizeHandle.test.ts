import { describe, expect, it } from 'vitest';

import ResizeHandle from '@/renderer/components/ResizeHandle.vue';
import { mountWithI18n, startPointerDrag } from '@test-utils';

function mountHandle(edge: 'left' | 'right') {
    const wrapper = mountWithI18n(ResizeHandle, {
        props: {
            edge,
            'min': 200,
            'max': 480,
            'modelValue': 300,
            'onUpdate:modelValue': (width: number) => {
                void wrapper.setProps({ modelValue: width });
            },
        },
    });
    return wrapper;
}

describe('ResizeHandle', () => {
    it('is a focusable slider that reports the width and its limits', () => {
        const wrapper = mountHandle('right');
        expect(wrapper.attributes()).toMatchObject({
            'role': 'slider',
            'tabindex': '0',
            'aria-orientation': 'vertical',
            'aria-valuenow': '300',
            'aria-valuemin': '200',
            'aria-valuemax': '480',
        });
    });

    it.each([
        { edge: 'right', x: 540, width: 340 },
        { edge: 'right', x: 460, width: 260 },
        { edge: 'left', x: 540, width: 260 },
        { edge: 'left', x: 460, width: 340 },
    ] as const)('on the $edge edge, a drag from 500 to $x makes 300 into $width', async ({ edge, x, width }) => {
        const wrapper = mountHandle(edge);
        const drag = startPointerDrag(wrapper.find('.resize-handle').element, 500);
        await drag.moveTo(x);
        expect(wrapper.props('modelValue')).toBe(width);
    });

    it('stays between min and max', async () => {
        const wrapper = mountHandle('right');
        const drag = startPointerDrag(wrapper.find('.resize-handle').element, 500);
        await drag.moveTo(5000);
        expect(wrapper.props('modelValue')).toBe(480);
        await drag.moveTo(-5000);
        expect(wrapper.props('modelValue')).toBe(200);
    });

    it('captures the pointer, so an iframe under it cannot swallow the drag', () => {
        const wrapper = mountHandle('right');
        const drag = startPointerDrag(wrapper.find('.resize-handle').element, 500, { pointerId: 7 });
        expect(drag.setPointerCapture).toHaveBeenCalledWith(7);
    });

    it('ignores moves after the button is released', async () => {
        const wrapper = mountHandle('right');
        const drag = startPointerDrag(wrapper.find('.resize-handle').element, 500);
        await drag.moveTo(540);
        drag.release();
        await drag.moveTo(600);
        expect(wrapper.props('modelValue')).toBe(340);
    });

    it('ignores the other mouse buttons', async () => {
        const wrapper = mountHandle('right');
        const drag = startPointerDrag(wrapper.find('.resize-handle').element, 500, { button: 2 });
        await drag.moveTo(540);
        expect(wrapper.props('modelValue')).toBe(300);
    });

    it.each([
        { key: 'ArrowRight', presses: 1, width: 350 },
        { key: 'ArrowLeft', presses: 1, width: 250 },
        { key: 'ArrowRight', presses: 9, width: 480 },
        { key: 'ArrowLeft', presses: 9, width: 200 },
    ])('$presses × $key takes 300 to $width', async ({ key, presses, width }) => {
        const wrapper = mountHandle('right');
        for (let i = 0; i < presses; i++) await wrapper.trigger('keydown', { key });
        expect(wrapper.props('modelValue')).toBe(width);
    });
});
