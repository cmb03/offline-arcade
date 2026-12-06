// The fixture's whole shell: publish the list of games so the test can reach it.
import { games } from 'arcade:games';

globalThis.__fixture = { games };
