/**
 * Defter fotoğrafı → satır satır metin (Claude vision).
 *
 * Model sadece YAZIYI AKTARIR; yapıya dönüştürme işini test edilmiş deterministik
 * `parseNotebook` yapar. Böylece AI'nın yorum hataları sınırlı kalır ve koç her
 * satırı editörde görür. API anahtarı yalnızca sunucuda durur.
 */
import Anthropic from '@anthropic-ai/sdk';
import type { VisionTranscriber } from '../services/importer.js';

const DATA_URL_RE = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/;

const TRANSCRIBE_SCHEMA = {
  type: 'object',
  properties: {
    lines: { type: 'array', items: { type: 'string' }, description: 'Defter satırları, yukarıdan aşağıya, yazıldığı gibi.' },
  },
  required: ['lines'],
  additionalProperties: false,
} as const;

const SYSTEM_PROMPT = `Bir fitness koçunun el yazısı antrenman defteri sayfasını metne aktarıyorsun.

Kurallar:
- Her defter satırını ayrı bir satır olarak, yukarıdan aşağıya ve yazıldığı gibi aktar. Yazım hatalarını düzeltme ("Dumbell", "Tripseps" olduğu gibi kalsın).
- Set x tekrar ifadelerini rakamlarıyla aynen yaz ("4x8-10", "3 x 40 Saniye", "3x12-10").
- "=", "-", "*", "(…)", "veya", "+" ve tırnak/ditto (") işaretlerini koru; bunlar anlam taşır.
- Kenara dikey yazılmış bölge adlarını (ör. "GÖĞÜS") ve sayfa logosu/filigranı gibi defterin kendi baskılarını aktarma.
- Üstü çizili yazıyı atla. Okuyamadığın kelime için en olası okumayı yaz; uydurma satır ekleme.
- Sayfa başındaki ad, tarih, ücret ("1200TL Ödendi") ve sayfa sonundaki serbest notları da aktar.`;

export function createClaudeTranscriber(opts: { model?: string } = {}): VisionTranscriber {
  const client = new Anthropic();
  const model = opts.model || process.env.ANTHROPIC_MODEL || 'claude-opus-5-5';

  return {
    async transcribe(imageDataUrl) {
      const match = DATA_URL_RE.exec(imageDataUrl);
      if (!match) throw new Error('unsupported image format');
      const mediaType = (match[1] === 'image/jpg' ? 'image/jpeg' : match[1]) as 'image/jpeg' | 'image/png' | 'image/webp';

      const response = await client.beta.messages.create({
        model,
        max_tokens: 8000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: TRANSCRIBE_SCHEMA } },
        system: SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: mediaType, data: match[2] } },
              { type: 'text', text: 'Bu defter sayfasını satır satır aktar.' },
            ],
          },
        ],
      });

      if (response.stop_reason === 'refusal') throw new Error('transcription refused');
      if (response.stop_reason === 'max_tokens') throw new Error('transcription truncated');
      const text = response.content
        .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
        .map((b) => b.text)
        .join('')
        .trim();
      const parsed = JSON.parse(text) as { lines: unknown };
      if (!Array.isArray(parsed.lines)) throw new Error('unexpected transcription shape');
      return parsed.lines.map((l) => String(l)).join('\n');
    },
  };
}
