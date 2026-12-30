export function publishImages(root: string, output?: string): Promise<void>;
export function seedImages(root: string, load: (path: string) => Promise<Buffer>): Promise<number>;
