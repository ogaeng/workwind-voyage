import { z } from "zod";

export const spaces = z.object({
  workspaces: z.array(z.object({ id: z.string().min(1), hostId: z.string().nullable() })),
  truncated: z.boolean(),
});
export type ObservationHost = {
  host: { call(name: string, params: Record<string, unknown>, options?: { signal: AbortSignal }): Promise<unknown> };
  events: { on(name: string, listen: (data: unknown) => void): { dispose(): void } };
};
export type WorkerHost = ObservationHost & {
  settings: { onDidChange(listener: (change: { key: string }) => void): { dispose(): void } };
  panels: {
    post(name: string, data: unknown): void;
    handle(
      name: string,
      fn: (
        input: unknown,
        ctx: {
          panel: { id: string; surface: "panel" | "editor"; contributionId: string };
          signal: AbortSignal;
        },
      ) => Promise<unknown>,
    ): void;
  };
};
