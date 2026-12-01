// Side-effect module: import FIRST in main.tsx so globals are patched before any library or
// component module captures requestAnimationFrame / observers.
import { installLeakMonitor } from "./leak-monitor";

installLeakMonitor();
