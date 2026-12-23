// Renders the sound bank off the main thread and hands the samples back without copying.
import { renderJobs } from './soundbank.js';

for (const job of renderJobs()) postMessage(job, job.data.map((d) => d.buffer));
postMessage({ done: true });
