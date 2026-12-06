// Build the arcade once before any test runs, unless a specific file was asked for.
import { writeBuild } from '../../build/build.mjs';

export default function globalSetup() {
  if (!process.env.ARCADE_FILE) writeBuild();
}
