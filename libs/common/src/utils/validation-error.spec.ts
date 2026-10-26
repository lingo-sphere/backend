import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, Min, ValidateNested } from 'class-validator';
import { validatedInput } from './ipa-admin.util';
import { AllExceptionsFilter } from '../filters/all-exceptions.filter';
class Option { @IsInt() @Min(0) index: number; }
class Payload { @ValidateNested({ each: true }) @Type(() => Option) options: Option[]; }
describe('Structured form validation errors', () => {
  it('retains nested numeric paths without including submitted values or DTO instances', () => {
    let exception: BadRequestException;
    try { validatedInput(Payload, { options: [{ index: -1 }] }); } catch (error) { exception = error; }
    expect(exception.getResponse()).toMatchObject({ statusCode: 400, field_errors: [{ path: ['options', 0, 'index'], messages: [expect.any(String)] }] });
    expect(JSON.stringify(exception.getResponse())).not.toContain('target');
  });
  it('preserves only explicit field errors through the production exception filter', () => {
    const json = jest.fn(), response = { status: jest.fn().mockReturnValue({ json }) }, request = { headers: {}, method: 'POST', url: '/practice/admin/listening' };
    const filter = new AllExceptionsFilter(); jest.spyOn((filter as any).logger, 'error').mockImplementation(() => undefined);
    const field_errors = [{ path: ['questions', 1, 'correct_answer'], messages: ['Invalid answer'] }];
    const host = { switchToHttp: () => ({ getResponse: () => response, getRequest: () => request }) } as any;
    filter.catch(new BadRequestException({ message: ['Invalid answer'], field_errors, privateValue: 'secret' }), host);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ field_errors, statusCode: 400 })); expect(json.mock.calls[0][0]).not.toHaveProperty('privateValue');
  });
});
