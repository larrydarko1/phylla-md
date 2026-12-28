<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const emit = defineEmits<{
    selectFolder: [];
}>();

const { t } = useI18n();
</script>

<template>
    <div class="welcome-content hero-content">
        <div class="welcome-logo hero-brand">
            <img
                draggable="false"
                src="@/renderer/assets/icons/icon.png"
                alt="Phylla logo"
                class="welcome-logo-icon hero-brand-icon" />
            <!-- eslint-disable-next-line @intlify/vue-i18n/no-raw-text -- brand name, not translated -->
            <span class="welcome-logo-text hero-brand-text">phylla.</span>
        </div>

        <button
            class="welcome-action btn-secondary"
            :aria-label="t('app.select_folder_description')"
            @click="emit('selectFolder')">
            {{ t('app.select_folder') }}
        </button>
    </div>
</template>

<style scoped lang="scss">
// –– Welcome ––––––––––––––––––––

// The hero's only control, so it is scaled up from `.btn-secondary` and filled
// with the panel surface — an outline alone on an empty screen reads as disabled.
.welcome-action {
    padding: $space-3 $space-6;
    background: $bg-primary;
    color: $text1;
    border-radius: $border-radius-lg;
    font-weight: $font-weight-medium;
    backdrop-filter: blur($backdrop-blur-sm);

    &:hover {
        background: $bg-hover;
        transform: scale($scale-hover);
    }

    &:active {
        transform: scale($scale-hover-sm);
    }
}
</style>
