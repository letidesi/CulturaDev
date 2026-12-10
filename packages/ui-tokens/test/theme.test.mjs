import assert from 'node:assert/strict';
import { test } from 'node:test';
import { theme } from 'antd';
import {
  colors,
  control,
  culturadevTheme,
  radii,
  spacing,
  typography,
} from '@culturadev/ui-tokens';

const resolved = theme.getDesignToken(culturadevTheme);

function luminance(hex) {
  const [red, green, blue] = hex
    .slice(1)
    .match(/.{2}/g)
    .map((part) => {
      const channel = Number.parseInt(part, 16) / 255;
      return channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first, second) {
  const light = luminance(first);
  const dark = luminance(second);
  return (Math.max(light, dark) + 0.05) / (Math.min(light, dark) + 0.05);
}

test('Ant Design resolves the exported theme and typography, spacing and controls', () => {
  assert.deepEqual(
    [resolved.colorPrimary, resolved.colorText, resolved.colorBgLayout].map(
      (color) => color.toUpperCase(),
    ),
    [colors.brand, colors.text, colors.canvas],
  );
  assert.deepEqual(
    [
      resolved.fontFamily,
      resolved.fontSize,
      resolved.fontSizeHeading1,
      resolved.lineHeight,
    ],
    [
      typography.family,
      typography.body,
      typography.heading1,
      typography.lineHeight,
    ],
  );
  assert.deepEqual(
    [
      resolved.padding,
      resolved.marginLG,
      resolved.borderRadius,
      resolved.controlHeight,
      resolved.lineWidthFocus,
      resolved.controlOutline.toUpperCase(),
    ],
    [
      spacing.lg,
      spacing.xl,
      radii.base,
      control.height,
      control.focusWidth,
      colors.focus,
    ],
  );
  assert.deepEqual(Object.values(spacing), [4, 8, 12, 16, 24, 32]);
});

test('text, links, primary actions and semantic statuses reach 4.5:1', () => {
  const pairs = [
    [resolved.colorText, resolved.colorBgContainer],
    [resolved.colorText, resolved.colorBgLayout],
    [resolved.colorTextSecondary, resolved.colorBgContainer],
    [resolved.colorTextSecondary, resolved.colorBgLayout],
    [resolved.colorLink, resolved.colorBgContainer],
    [resolved.colorLinkHover, resolved.colorBgContainer],
    [resolved.colorLinkActive, resolved.colorBgContainer],
    [resolved.colorTextLightSolid, resolved.colorPrimary],
    [resolved.colorTextLightSolid, resolved.colorPrimaryHover],
    [resolved.colorTextLightSolid, resolved.colorPrimaryActive],
    [resolved.colorSuccessText, resolved.colorSuccessBg],
    [resolved.colorWarningText, resolved.colorWarningBg],
    [resolved.colorErrorText, resolved.colorErrorBg],
    [resolved.colorInfoText, resolved.colorInfoBg],
  ];
  for (const [foreground, background] of pairs) {
    assert.ok(
      contrast(foreground, background) >= 4.5,
      `${foreground} on ${background}`,
    );
  }
});

test('essential control boundaries and focus indicators reach 3:1', () => {
  for (const color of [
    resolved.colorBorder,
    resolved.colorPrimaryBorder,
    resolved.controlOutline,
    resolved.colorErrorOutline,
    resolved.colorWarningOutline,
  ]) {
    for (const background of [
      resolved.colorBgLayout,
      resolved.colorBgContainer,
    ]) {
      assert.ok(contrast(color, background) >= 3, `${color} on ${background}`);
    }
  }
});
