// Định nghĩa kiểu dữ liệu TypeScript cho thư viện soft-delete-plugin-mongoose.

declare module 'soft-delete-plugin-mongoose' {
  import { Model, Schema } from 'mongoose';

  export interface SoftDeleteDocument {
    isDeleted?: boolean;
    deletedAt?: Date | null;
  }

  export interface SoftDeleteModel<T> extends Model<T> {
    find<ResultDoc = T>(filter?: any, projection?: any, options?: any): any;
    findOne<ResultDoc = T>(filter?: any, projection?: any, options?: any): any;
    findById<ResultDoc = T>(id: any, projection?: any, options?: any): any;
    softDelete(filter?: any, options?: any): Promise<any>;
    restore(filter?: any, options?: any): Promise<any>;
    findDeleted(filter?: any, projection?: any, options?: any): Promise<any>;
  }

  export const softDeletePlugin: (schema: Schema) => void;
}
