import { describe, expect, it, vi } from 'vitest';
import {
  GamepadController,
  detectGamepadGlyph,
  getGlyphPromptMap,
  snapHexNeighborByVector
} from '../../src/input/GamepadController';

function makeMockGamepad(opts: {
  readonly id?: string;
  readonly axes?: number[];
  readonly pressedButtons?: number[];
}): Gamepad {
  const buttons = Array.from({ length: 16 }, (_, idx) => ({
    pressed: Boolean(opts.pressedButtons?.includes(idx)),
    touched: Boolean(opts.pressedButtons?.includes(idx)),
    value: opts.pressedButtons?.includes(idx) ? 1 : 0
  }));
  return {
    id: opts.id ?? 'Xbox Wireless Controller (STANDARD GAMEPAD)',
    index: 0,
    connected: true,
    mapping: 'standard',
    axes: opts.axes ?? [0, 0, 0, 0],
    buttons,
    timestamp: 0,
    hapticActuators: []
  } as unknown as Gamepad;
}

describe('R3.1 Native GamepadController & Steam Deck Hex Snapping', () => {
  it('auto-detects Steam Deck, PlayStation, and Xbox glyphs accurately', () => {
    expect(detectGamepadGlyph('Valve Steam Deck Controller (Vendor: 28de)')).toBe('steamdeck');
    expect(detectGamepadGlyph('DualSense Wireless Controller (054c)')).toBe('playstation');
    expect(detectGamepadGlyph('Xbox Series X Controller')).toBe('xbox');

    const ps = getGlyphPromptMap('playstation', 'en-US');
    expect(ps.confirm).toBe('✕');
    expect(ps.cancel).toBe('○');
    expect(ps.nextReady).toBe('L1/R1');

    const deck = getGlyphPromptMap('steamdeck', 'zh-CN');
    expect(deck.deviceLabel).toBe('Steam Deck');
    expect(deck.confirm).toBe('A');
  });

  it('snaps stick vectors cleanly onto all 6 pointy-top hex neighbors and respects board bounds', () => {
    const center = { x: 4, y: 4 };
    const east = snapHexNeighborByVector(center, 1, 0, 10, 8);
    const west = snapHexNeighborByVector(center, -1, 0, 10, 8);
    const southEast = snapHexNeighborByVector(center, 0.5, 0.86, 10, 8);
    const northWest = snapHexNeighborByVector(center, -0.5, -0.86, 10, 8);

    expect(east).toEqual({ x: 5, y: 4 });
    expect(west).toEqual({ x: 3, y: 4 });
    expect(southEast).not.toBeNull();
    expect(northWest).not.toBeNull();
    expect(southEast!.y).toBe(5);
    expect(northWest!.y).toBe(3);

    // Within deadzone returns null
    expect(snapHexNeighborByVector(center, 0.1, -0.1, 10, 8)).toBeNull();
    // Edge clamp: moving west from x=0 returns null
    expect(snapHexNeighborByVector({ x: 0, y: 4 }, -1, 0, 10, 8)).toBeNull();
  });

  it('emits edge-triggered button actions, stick repeat cadence, and glyph switch callbacks', () => {
    const onStepHex = vi.fn();
    const onAction = vi.fn();
    const onGlyphChange = vi.fn();
    const onRightStickPan = vi.fn();
    const ctrl = new GamepadController({
      onStepHex,
      onAction,
      onGlyphChange,
      onRightStickPan
    });

    // Frame 1: Press A (0) + push Left Stick East + Right Stick pan on Steam Deck
    const pad1 = makeMockGamepad({
      id: 'Steam Virtual Gamepad (Valve)',
      axes: [0.9, 0, 0.6, -0.5],
      pressedButtons: [0, 3]
    });
    ctrl.pollOnce(100, [pad1]);
    expect(onAction).toHaveBeenCalledWith('confirm');
    expect(onAction).toHaveBeenCalledWith('danger_zone');
    expect(onStepHex).toHaveBeenCalledTimes(1);
    expect(onRightStickPan).toHaveBeenCalledTimes(1);
    expect(onGlyphChange).toHaveBeenCalledWith('steamdeck');

    // Frame 2 (+100ms): still held -> buttons do NOT re-fire; stick waits for 250ms initial repeat
    ctrl.pollOnce(200, [pad1]);
    expect(onAction).toHaveBeenCalledTimes(2);
    expect(onStepHex).toHaveBeenCalledTimes(1);

    // Frame 3 (+300ms): stick repeats cleanly
    ctrl.pollOnce(400, [pad1]);
    expect(onStepHex).toHaveBeenCalledTimes(2);
  });
});
