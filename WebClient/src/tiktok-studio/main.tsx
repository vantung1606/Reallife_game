import '../ui/baloo2.css';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/be-vietnam-pro/800.css';
import './studio.css';
import { render } from 'preact';
import { StoryStudio } from './StoryStudio';

// Note: 3D game auto-recorder modules (`scenes.ts`, `topics.ts`) are intentionally kept intact
// so they can be re-enabled anytime while Story Studio takes center stage.
render(<StoryStudio />, document.getElementById('app')!);
