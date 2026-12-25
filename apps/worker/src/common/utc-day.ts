export const dayMs = 24 * 60 * 60 * 1000;

export const utcDay = (time: number) => new Date(time).toISOString().slice(0, 10);
