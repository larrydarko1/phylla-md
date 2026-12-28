<script setup lang="ts">
type Props = {
    /** The side of the panel the handle sits on: pulling away from the panel widens it. */
    edge: 'left' | 'right';
    min: number;
    max: number;
};

const props = defineProps<Props>();
const width = defineModel<number>({ required: true });

const KEYBOARD_STEP = 50;

let drag: { startX: number; startWidth: number } | null = null;

function startDrag(e: PointerEvent): void {
    if (e.button !== 0 || !(e.currentTarget instanceof Element)) return;
    // Without capture, the PDF viewer's iframe swallows the moves and the release, and the drag never ends
    e.currentTarget.setPointerCapture(e.pointerId);
    drag = { startX: e.clientX, startWidth: width.value };
}

function moveDrag(e: PointerEvent): void {
    if (drag === null) return;
    const moved = e.clientX - drag.startX;
    setWidth(drag.startWidth + (props.edge === 'right' ? moved : -moved));
}

function endDrag(): void {
    drag = null;
}

function setWidth(value: number): void {
    width.value = Math.min(props.max, Math.max(props.min, value));
}
</script>

<template>
    <div
        class="resize-handle"
        role="slider"
        aria-orientation="vertical"
        :aria-valuenow="width"
        :aria-valuemin="min"
        :aria-valuemax="max"
        tabindex="0"
        @mousedown.prevent
        @pointerdown="startDrag"
        @pointermove="moveDrag"
        @lostpointercapture="endDrag"
        @keydown.left="setWidth(width - KEYBOARD_STEP)"
        @keydown.right="setWidth(width + KEYBOARD_STEP)" />
</template>

<style scoped lang="scss">
.resize-handle {
    width: $size-2;
    cursor: col-resize;
    z-index: $z-raised;
    touch-action: none;
    transition: background $transition-fast;

    &:hover,
    &:active {
        background: $accent-color;
        opacity: $opacity-mid-low;
    }
}
</style>
