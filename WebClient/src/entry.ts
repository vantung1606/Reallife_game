import { openShell } from './shell';
// Phones get a page that only holds the game and turns it; everything else starts the game itself.
if (!openShell()) void import('./main');
