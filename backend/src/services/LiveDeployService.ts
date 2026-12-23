/**
 * LiveDeployService — Deployed-Link Feature
 *
 * Deploys a ZIP buffer to Netlify via their API and generates a QR code
 * data-URL for the resulting live link.
 */

import QRCode from 'qrcode';
import { logger } from '../utils/errorLogger';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Result of a successful deployment */
export interface DeployResult {
  /** The live HTTPS URL of the deployed site */
  liveUrl: string;
  /** Base-64 data-URL PNG of a QR code pointing to liveUrl */
  qrCodeUrl: string;
  /** Netlify deploy / site ID */
  deployId: string;
}

/** Netlify API response shape (subset) */
interface NetlifySiteResponse {
  id: string;
  site_id: string;
  ssl_url?: string;
  url?: string;
  deploy_ssl_url?: string;
  deploy_url?: string;
  name?: string;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export class LiveDeployService {
  private authToken: string;
  private apiBase = 'https://api.netlify.com/api/v1';

  constructor() {
    const token = process.env.NETLIFY_AUTH_TOKEN;
    if (!token) {
      logger.logWarning('NETLIFY_AUTH_TOKEN is not set — live deployments will fail at runtime');
    }
    this.authToken = token || '';
  }

  // -----------------------------------------------------------------------
  // deployZipBuffer
  // -----------------------------------------------------------------------

  /**
   * Deploy a ZIP buffer to Netlify and return the live URL + QR code.
   *
   * Sends a single `POST /api/v1/sites` with `Content-Type: application/zip`
   * which instructs Netlify to create a new site from the raw archive.
   *
   * @param zipBuffer — The ZIP archive as a Node.js Buffer.
   * @returns DeployResult with liveUrl, qrCodeUrl, deployId.
   */
  async deployZipBuffer(zipBuffer: Buffer): Promise<DeployResult> {
    if (!this.authToken) {
      throw new Error(
        'NETLIFY_AUTH_TOKEN is not configured. Set it in your .env file to enable live deployments.',
      );
    }

    logger.logInfo('LiveDeploy: uploading ZIP to Netlify', {
      bufferSize: zipBuffer.length,
    });

    // POST the raw ZIP to Netlify
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60_000); // 60 s timeout

    let response: Response;
    try {
      response = await fetch(`${this.apiBase}/sites`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/zip',
          Authorization: `Bearer ${this.authToken}`,
        },
        body: zipBuffer,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!response.ok) {
      const errorBody = await response.text().catch(() => 'unknown');
      throw new Error(
        `Netlify API returned ${response.status} ${response.statusText}: ${errorBody}`,
      );
    }

    const data = (await response.json()) as NetlifySiteResponse;

    // Extract the live URL (prefer SSL)
    const liveUrl =
      data.ssl_url ||
      data.deploy_ssl_url ||
      data.url ||
      data.deploy_url ||
      '';

    if (!liveUrl) {
      throw new Error('Netlify API did not return a site URL');
    }

    const deployId = data.site_id || data.id || 'unknown';

    logger.logInfo('LiveDeploy: site deployed successfully', {
      liveUrl,
      deployId,
    });

    // Generate QR code data-URL
    const qrCodeUrl = await this.generateQRCode(liveUrl);

    return { liveUrl, qrCodeUrl, deployId };
  }

  // -----------------------------------------------------------------------
  // QR Code helper
  // -----------------------------------------------------------------------

  /**
   * Generate a base-64 PNG data-URL QR code for the given URL.
   */
  async generateQRCode(url: string): Promise<string> {
    try {
      const dataUrl = await QRCode.toDataURL(url, {
        errorCorrectionLevel: 'M',
        margin: 2,
        width: 256,
        color: {
          dark: '#000000',
          light: '#ffffff',
        },
      });
      return dataUrl;
    } catch (err) {
      logger.logWarning('LiveDeploy: QR code generation failed', {
        error: err instanceof Error ? err.message : String(err),
      });
      // Return empty string rather than crashing the deploy flow
      return '';
    }
  }

  // -----------------------------------------------------------------------
  // Utility: build a ZIP buffer from raw file entries
  // -----------------------------------------------------------------------

  /**
   * Create an in-memory ZIP buffer from an array of file entries.
   * This is a convenience wrapper used by the /deploy route when the
   * caller supplies `{ files: [...] }` instead of a pre-built buffer.
   */
  static async buildZipBufferFromFiles(
    files: Array<{ path: string; content: string }>,
  ): Promise<Buffer> {
    // Use dynamic import so we don't add a hard dependency on archiver here —
    // archiver is already a project dependency.
    const archiver = (await import('archiver')).default;
    const { PassThrough } = await import('stream');

    return new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      const passThrough = new PassThrough();

      passThrough.on('data', (chunk: Buffer) => chunks.push(chunk));
      passThrough.on('end', () => resolve(Buffer.concat(chunks)));
      passThrough.on('error', reject);

      const archive = archiver('zip', { zlib: { level: 9 } });
      archive.on('error', reject);
      archive.pipe(passThrough);

      for (const file of files) {
        archive.append(file.content, { name: file.path });
      }

      archive.finalize();
    });
  }
}
