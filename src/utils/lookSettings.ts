/** How the view follows a drag, separately for each axis */
export interface LookAxis {
  /** Times the standard speed */
  speed: number;
  /** Looks the opposite way to the drag */
  flip: boolean;
}

export interface LookSettings {
  /** Right and left */
  x: LookAxis;
  /** Up and down */
  y: LookAxis;
}

export const MIN_LOOK_SPEED = 0.2;
export const MAX_LOOK_SPEED = 3;
export const DEFAULT_LOOK: LookSettings = { x: { speed: 1, flip: false }, y: { speed: 1, flip: false } };

const KEY = 'ritstudio_look';

const readAxis = (value: unknown): LookAxis => {
  const { speed, flip } = (value ?? {}) as Partial<LookAxis>;
  return {
    speed: typeof speed === 'number' && speed > 0 ? Math.min(MAX_LOOK_SPEED, Math.max(MIN_LOOK_SPEED, speed)) : 1,
    flip: flip === true,
  };
};

export function loadLook(): LookSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { x: readAxis(saved?.x), y: readAxis(saved?.y) };
  } catch {
    return DEFAULT_LOOK;
  }
}

export function saveLook(look: LookSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(look));
  } catch {
    // Without storage the settings last until the page is closed
  }
}
