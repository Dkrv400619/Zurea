// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  applyAppearanceToDom,
  clampEditorFontSizePx,
  DEFAULT_EDITOR_SETTINGS,
  EDITOR_FONT_SIZE_MAX,
  EDITOR_FONT_SIZE_MIN,
  resolveAppearance,
  resolveEditorSettings,
  resolveEffectiveSurfaceTheme,
} from './appearance';
import type { WorkspaceSettings } from '../types/workspace';

describe('appearance & editor settings', () => {
  it('clamps editor fontSizePx strictly between 14 and 20', () => {
    expect(clampEditorFontSizePx(8)).toBe(EDITOR_FONT_SIZE_MIN);
    expect(clampEditorFontSizePx(13.4)).toBe(14);
    expect(clampEditorFontSizePx(16)).toBe(16);
    expect(clampEditorFontSizePx(17.6)).toBe(18);
    expect(clampEditorFontSizePx(28)).toBe(EDITOR_FONT_SIZE_MAX);
    expect(clampEditorFontSizePx(Number.NaN)).toBe(DEFAULT_EDITOR_SETTINGS.fontSizePx);
    expect(clampEditorFontSizePx('not-a-number')).toBe(DEFAULT_EDITOR_SETTINGS.fontSizePx);
  });

  it('provides safe fallbacks in resolveEditorSettings for legacy workspaces without settings.editor', () => {
    const legacySmall: WorkspaceSettings = {
      accentColor: 'indigo',
      editorFontSize: 'sm',
      defaultWideDocs: false,
    };
    const resolvedSmall = resolveEditorSettings(legacySmall);
    expect(resolvedSmall.fontSizePx).toBe(14);
    expect(resolvedSmall.desktopWidth).toBe('standard');
    expect(resolvedSmall.lineHeight).toBe('comfortable');
    expect(resolvedSmall.autoHideHeaderOnScroll).toBe(true);
    expect(resolvedSmall.openMobileInReadMode).toBe(true);

    const legacyWideLarge: WorkspaceSettings = {
      accentColor: 'emerald',
      editorFontSize: 'lg',
      defaultWideDocs: true,
    };
    const resolvedWide = resolveEditorSettings(legacyWideLarge);
    expect(resolvedWide.fontSizePx).toBe(18);
    expect(resolvedWide.desktopWidth).toBe('full');
  });

  it('resolves followSystemTheme using preferredLightTheme and preferredDarkTheme', () => {
    const ap = resolveAppearance('pure', {
      accentColor: 'indigo',
      editorFontSize: 'md',
      defaultWideDocs: false,
      appearance: {
        theme: 'pure',
        followSystemTheme: true,
        preferredLightTheme: 'warm-paper',
        preferredDarkTheme: 'amoled',
        accentColor: 'amber',
        surfaceStyle: 'minimal',
        uiFontFamily: 'system',
        fontFamily: 'serif',
        fontSize: 'md',
        pageWidth: 'wide',
        uiDensity: 'compact',
      },
    });

    expect(ap.surfaceStyle).toBe('minimal');
    expect(ap.uiFontFamily).toBe('system');
    expect(ap.uiDensity).toBe('compact');
    expect(resolveEffectiveSurfaceTheme(ap, false)).toBe('warm-paper');
    expect(resolveEffectiveSurfaceTheme(ap, true)).toBe('amoled');
  });

  it('applies --editor-* CSS custom properties and data attributes to DOM', () => {
    const ap = resolveAppearance('graphite', {
      accentColor: 'cyan',
      editorFontSize: 'md',
      defaultWideDocs: false,
      appearance: {
        theme: 'graphite',
        accentColor: 'cyan',
        surfaceStyle: 'minimal',
        uiFontFamily: 'system',
        fontFamily: 'serif',
        fontSize: 'md',
        pageWidth: 'wide',
        uiDensity: 'default',
      },
    });
    const ed = resolveEditorSettings({
      accentColor: 'cyan',
      editorFontSize: 'md',
      defaultWideDocs: false,
      editor: {
        fontSizePx: 25, // intentionally above max to verify clamping
        lineHeight: 'wide',
        paragraphSpacing: 'wide',
        desktopWidth: 'wide',
        mobileMargin: 'comfortable',
        headingScale: 'editorial',
        focusModeDimParagraphs: false,
      },
    });

    applyAppearanceToDom(ap, { editor: ed });

    const root = document.documentElement;
    expect(root.dataset.theme).toBe('graphite');
    expect(root.dataset.surfaceStyle).toBe('minimal');
    expect(root.dataset.headingScale).toBe('editorial');
    expect(root.dataset.focusDim).toBe('false');
    expect(root.style.getPropertyValue('--editor-font-size')).toBe('20px');
    expect(root.style.getPropertyValue('--editor-line-height')).toBe('1.85');
    expect(root.style.getPropertyValue('--editor-paragraph-spacing')).toBe('0.95em');
    expect(root.style.getPropertyValue('--editor-mobile-margin')).toBe('26px');
    expect(root.style.getPropertyValue('--editor-max-width')).toBe('960px');
  });
});
