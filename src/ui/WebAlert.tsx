import React from 'react';

/** Phones have their own pop-up boxes. This file is the do-nothing version; WebAlert.web.tsx supplies them in the browser. */
export function installWebAlert(): void {}
export function WebAlertHost(): React.ReactElement | null {
  return null;
}
