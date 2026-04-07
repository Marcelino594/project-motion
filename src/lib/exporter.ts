import { BaseDirectory, mkdir, exists, remove, writeFile } from '@tauri-apps/plugin-fs';
import { Command } from '@tauri-apps/plugin-shell';
import { appDataDir, join } from '@tauri-apps/api/path';

export class ExportManager {
  private frameCount = 0;
  private tempDir = 'temp_frames';

  constructor() {}

  /**
   * Prepares the temporary directory on the OS local file system for raw frames.
   */
  async initFFmpeg(onLoadProgress?: (ratio: number) => void) {
    if (onLoadProgress) onLoadProgress(1);

    // Defensive check for non-Tauri environment (browser mode)
    if (!(window as any).__TAURI_INTERNALS__) {
      console.warn("[Native] Tauri environment not detected. Export features will be disabled.");
      return;
    }

    try {
      const appData = await appDataDir();
      const frameDir = await join(appData, this.tempDir);
      console.log("[Native] Initializing Save Path: ", frameDir);

      const hasDir = await exists(this.tempDir, { baseDir: BaseDirectory.AppData });
      if (hasDir) {
        // Clear out ghost frames from a previous crashed run
        await remove(this.tempDir, { baseDir: BaseDirectory.AppData, recursive: true });
      }
      
      await mkdir(this.tempDir, { baseDir: BaseDirectory.AppData, recursive: true });
      console.log("[Native] Directory Created Successfully at: ", frameDir);
    } catch (err) {
      console.error("[Native] Critical failure during directory initialization: ", err);
      // Don't re-throw if it's just a permission error or environment mismatch, 
      // but log it so the app doesn't crash entirely.
    }
  }

  startCapture() {
    this.frameCount = 0;
  }

  /**
   * Captures a frame from the canvas and saves it to the local filesystem.
   * Uses an asynchronous approach to avoid blocking the main UI thread.
   */
  async captureFrame(canvas: HTMLCanvasElement): Promise<void> {
    if (!(window as any).__TAURI_INTERNALS__) return;

    try {
      this.frameCount++;
      const frameName = `frame_${this.frameCount.toString().padStart(4, '0')}.png`;
      
      // Use toBlob for non-blocking extraction
      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((b) => resolve(b), 'image/png');
      });

      if (!blob) throw new Error("Failed to extract blob from canvas");
      
      const arrayBuffer = await blob.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      
      const appData = await appDataDir();
      const filePath = await join(appData, this.tempDir, frameName);
      
      await writeFile(filePath, bytes);
    } catch (err) {
      console.error(`[Native] Error Saving Frame ${this.frameCount}:`, err);
    }
  }

  /**
   * Engages @tauri-apps/plugin-shell to run FFmpeg on the dumped PNGs.
   */
  async finalizeExport(onProgress?: (progress: number) => void): Promise<Blob> {
    if (!(window as any).__TAURI_INTERNALS__) {
      throw new Error("Exporting is only available in the Desktop App.");
    }

    try {
      const appData = await appDataDir();
      const inputPath = await join(appData, this.tempDir, 'frame_%04d.png');
      const outputPath = await join(appData, `output_${Date.now()}.mp4`); // Unique filename

      console.log("[Native] Finalizing Export...");

      const encoders = ['h264_nvenc', 'h264_amf', 'libx264'];
      let success = false;
      let finalCode = 0;
      let usedOutputPath = outputPath;
      
      for (const encoder of encoders) {
        console.log(`[Native FFmpeg] Attempting compilation via: ${encoder}`);
        const command = Command.create('ffmpeg', [
          '-y',
          '-framerate', '60',
          '-i', inputPath,
          '-c:v', encoder,
          '-preset', 'fast',
          '-crf', '18',
          '-pix_fmt', 'yuv420p',
          usedOutputPath
        ]);

        command.stderr.on('data', (line: string) => {
          const match = line.match(/frame=\s*(\d+)/);
          if (match && onProgress && this.frameCount > 0) {
             const frameDone = parseInt(match[1]);
             onProgress(Math.min((frameDone / this.frameCount), 1.0));
          }
        });

        const output = await command.execute();
        if (output.code === 0) {
          success = true;
          break;
        } else {
          console.warn(`[Native FFmpeg] Encoder ${encoder} failed, cascading...`);
          finalCode = output.code ?? 1;
        }
      }

      if (!success) {
        throw new Error(`[Native FFmpeg] All render pipelines failed. Code ${finalCode}`);
      }

      const mp4Data = await (await import('@tauri-apps/plugin-fs')).readFile(usedOutputPath);
      
      // Cleanup Temp Frames and the output file itself after reading it into memory
      try {
        await remove(this.tempDir, { baseDir: BaseDirectory.AppData, recursive: true });
        await remove(usedOutputPath);
      } catch (e) {}

      return new Blob([mp4Data.buffer], { type: 'video/mp4' });
    } catch (err) {
      console.error("[Native] Export Finalization Error:", err);
      throw err;
    }
  }

  // Bridging method to match App.tsx signature
  async stopCapture(): Promise<Blob | null> {
    return null; // No longer generates intermediate WEBM in RAM
  }
}
