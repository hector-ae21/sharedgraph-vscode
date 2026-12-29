import { rm } from 'node:fs/promises';

const folders = { build: ['dist'], test: ['.test-build'] };
const wanted = process.argv[2];

for (const folder of wanted ? folders[wanted] : Object.values(folders).flat()) {
  await rm(folder, { recursive: true, force: true });
}
