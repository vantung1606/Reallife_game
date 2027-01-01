import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import './studio.css';
import { render } from 'preact';
import { StoryStudio } from './StoryStudio';

// Note: 3D game auto-recorder modules (`scenes.ts`, `topics.ts`) are intentionally kept intact
// so they can be re-enabled anytime while Story Studio takes center stage.
render(<StoryStudio />, document.getElementById('app')!);
