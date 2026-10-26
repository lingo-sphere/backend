import { BadRequestException } from '@nestjs/common';
import { ValidationError } from 'class-validator';
export interface FormFieldError { path: (string | number)[]; messages: string[] }
export function validationException(errors: ValidationError[]) {
  const fields: FormFieldError[] = [];
  const visit = (rows: ValidationError[], parent: (string | number)[] = []) => {
    for (const error of rows) {
      const part = /^\d+$/.test(error.property) ? Number(error.property) : error.property;
      const path = [...parent, part], messages = Object.values(error.constraints || {});
      if (messages.length) fields.push({ path, messages });
      if (error.children?.length) visit(error.children, path);
    }
  };
  visit(errors);
  return new BadRequestException({ statusCode: 400, error: 'Bad Request', message: fields.flatMap(field => field.messages), field_errors: fields });
}
