import { BadRequestException } from '@nestjs/common';

/** Shared by course assessments and practice; trust audio bytes, not client transcripts. */
export function speakingAudio(input: {
  audio_data?: string;
  mime_type?: string;
}) {
  const value = input.audio_data;
  if (typeof value !== 'string' || value.length > 12 * 1024 * 1024)
    throw new BadRequestException('Thiếu audio hoặc bản thu quá lớn');
  const dataUrl = value.startsWith('data:')
    ? value.match(/^data:([^,]+);base64,([\s\S]+)$/)
    : null;
  if (value.startsWith('data:') && !dataUrl)
    throw new BadRequestException('Dữ liệu bản thu không hợp lệ');
  const mime = (input.mime_type || dataUrl?.[1] || 'audio/webm')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (
    ![
      'audio/webm',
      'audio/mp4',
      'audio/m4a',
      'audio/wav',
      'audio/x-wav',
      'audio/mpeg',
      'audio/ogg',
      'audio/aac',
      'audio/opus',
    ].includes(mime)
  )
    throw new BadRequestException('Định dạng ghi âm không được hỗ trợ');
  if (dataUrl && dataUrl[1].split(';')[0].toLowerCase() !== mime)
    throw new BadRequestException('Định dạng khai báo không khớp bản thu');
  const base64 = (dataUrl ? dataUrl[2] : value).replace(/\s/g, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))
    throw new BadRequestException('Dữ liệu audio không phải base64 hợp lệ');
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length < 100)
    throw new BadRequestException('Bản thu trống hoặc quá ngắn');
  return { buffer, base64, mime };
}
