import sharp from 'sharp';
import { WritingImageService } from './writing-image.service';
import { feedbackTask } from '@libs/common/src/utils/writing-feedback.test-fixtures';

describe('Writing image preparation', () => {
  const id = '111111111111111111111111';
  const picture = { ...feedbackTask, exercise_type: 'DESCRIBE_PICTURE', task_image_id: id };
  it('shrinks without cropping and removes the large input from the provider payload', async () => {
    const buffer = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: '#336699' } }).png().toBuffer();
    const service = new WritingImageService({} as any);
    const image = await service.optimize({ mime_type: 'image/png', data: buffer.toString('base64') });
    expect(image.width).toBe(1280);
    expect(image.height).toBe(640);
    expect(image.bytes).toBeLessThan(1024 * 1024);
    expect(image.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect((await sharp(Buffer.from(image.data, 'base64')).metadata()).format).toBe('jpeg');
  });
  it('deduplicates concurrent downloads and reuses the prepared asset', async () => {
    const data = (await sharp({ create: { width: 20, height: 10, channels: 3, background: 'white' } }).jpeg().toBuffer()).toString('base64');
    const discovery = { callService: jest.fn(async (_service: string, _url: string, _options: unknown) => ({ data, mime_type: 'image/jpeg' })) };
    const service = new WritingImageService(discovery as any);
    const [a, b] = await Promise.all([service.load(picture), service.load(picture)]);
    expect(a.sha256).toBe(b.sha256);
    await service.load(picture);
    expect(discovery.callService).toHaveBeenCalledTimes(1);
    expect(discovery.callService.mock.calls[0][1]).toBe(`/media/files/${id}/assessment-image`);
  });
  it('does not request images for essays or legacy description-only tasks', async () => {
    const discovery = { callService: jest.fn() };
    const service = new WritingImageService(discovery as any);
    expect(await service.load({ ...feedbackTask, task_image_id: id })).toBeUndefined();
    expect(await service.load({ ...feedbackTask, exercise_type: 'DESCRIBE_PICTURE' })).toBeUndefined();
    expect(discovery.callService).not.toHaveBeenCalled();
  });
  it('fails explicitly instead of silently falling back after an image error', async () => {
    const service = new WritingImageService({ callService: jest.fn(async () => null) } as any);
    await expect(service.load(picture)).rejects.toThrow('Không tải được ảnh');
    await expect(service.load({ ...picture, task_image_id: 'https://localhost/private' })).rejects.toThrow('WRITING_IMAGE_INVALID');
    await expect(service.optimize({ mime_type: 'text/html', data: 'aGVsbG8=' })).rejects.toThrow('WRITING_IMAGE_INVALID');
  });
});
