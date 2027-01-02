// DirHaven-only modules the player imports but a page outside DirHaven must not run:
// its site analytics, and its moderation button (which posts to DirHaven's own database).
export const optedOut = () => true;
export default function Nothing() { return null; }
