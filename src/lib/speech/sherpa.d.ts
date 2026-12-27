/** Only what we use of sherpa-onnx-node, which ships without TypeScript types. */
declare module "sherpa-onnx-node" {
  export class OfflineTts {
    static createAsync(config: unknown): Promise<OfflineTts>;
    generateAsync(request: {
      text: string;
      enableExternalBuffer?: boolean;
      generationConfig: { sid: number; speed: number; numSteps: number; extra: Record<string, string> };
    }): Promise<{ samples: Float32Array; sampleRate: number }>;
  }
  const sherpa: { OfflineTts: typeof OfflineTts };
  export default sherpa;
}
