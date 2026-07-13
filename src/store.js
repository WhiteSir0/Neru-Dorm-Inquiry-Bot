import { promises as fs } from 'node:fs';
import { join } from 'node:path';

export class GuildStore {
  constructor(basePath) {
    this.basePath = basePath;
  }

  path(guildId) {
    return join(this.basePath, 'guilds', guildId, 'settings.json');
  }

  async get(guildId) {
    try {
      return JSON.parse(await fs.readFile(this.path(guildId), 'utf8'));
    } catch (error) {
      if (error?.code === 'ENOENT') return null;
      throw error;
    }
  }

  async set(guildId, settings) {
    const path = this.path(guildId);
    await fs.mkdir(join(this.basePath, 'guilds', guildId), { recursive: true });
    const temporary = `${path}.${process.pid}.tmp`;
    await fs.writeFile(temporary, JSON.stringify(settings, null, 2));
    await fs.rename(temporary, path);
  }

  async remove(guildId) {
    await fs.rm(join(this.basePath, 'guilds', guildId), { recursive: true, force: true });
  }
}
