// Service quản lý giỏ hàng của học viên bằng các thao tác MongoDB nguyên tử tránh xung đột phiên bản.
import {
  ConflictException,
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { EnrollmentService } from '@apps/course-service/src/services/enrollment.service';
import {
  Course,
  CourseDocument,
  CourseModel,
} from '@apps/course-service/src/schemas/course.schema';
import {
  Cart,
  CartDocument,
  CartItem,
  CartModel,
} from '@apps/course-service/src/schemas/cart.schema';

@Injectable()
export class CartService {
  constructor(
    @InjectModel(Cart.name) private readonly cartModel: CartModel,
    @InjectModel(Course.name) private readonly courseModel: CourseModel,
    private readonly enrollmentService: EnrollmentService,
  ) {}

  private async findCourseByIdOrSlug(
    courseId: string,
  ): Promise<CourseDocument | null> {
    if (Types.ObjectId.isValid(courseId)) {
      const byId = await this.courseModel.findById(courseId);
      if (byId) return byId;
    }
    return this.courseModel.findOne({ slug: courseId });
  }

  private calculateTotalAmount(items: CartItem[]): number {
    return items.reduce((acc, item) => {
      const effectivePrice =
        item.discount_price && item.discount_price > 0
          ? item.discount_price
          : item.price;
      return acc + (effectivePrice || 0);
    }, 0);
  }

  private async ensureCartDocument(userId: string): Promise<CartDocument> {
    try {
      const doc = await this.cartModel.findOneAndUpdate(
        { user_id: userId },
        {
          $setOnInsert: {
            user_id: userId,
            items: [],
            total_amount: 0,
            total_items: 0,
            isDeleted: false,
            deletedAt: null,
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
      if (doc) return doc;
    } catch (err: unknown) {
      const mongoErr = err as { code?: number };
      if (mongoErr?.code !== 11000) {
        throw err;
      }
    }

    const existing = await this.cartModel.findOne({ user_id: userId });
    if (!existing) {
      throw new NotFoundException('Không thể khởi tạo giỏ hàng');
    }
    return existing;
  }

  private async syncCartTotals(doc: CartDocument): Promise<CartDocument> {
    const nextTotalItems = doc.items.length;
    const nextTotalAmount = this.calculateTotalAmount(doc.items);
    await this.cartModel.updateOne(
      { _id: doc._id, __v: doc.__v },
      { $set: { total_items: nextTotalItems, total_amount: nextTotalAmount } },
    );
    doc.total_items = nextTotalItems;
    doc.total_amount = nextTotalAmount;
    return doc;
  }

  async getCart(userId: string) {
    if (!userId) {
      return {
        user_id: '',
        items: [],
        total_amount: 0,
        total_items: 0,
      };
    }

    if (await this.enrollmentService.checkVipStatus(userId)) {
      return this.clearCart(userId);
    }

    const cart = await this.ensureCartDocument(userId);

    if (cart.items && cart.items.length > 0) {
      const courseIds = cart.items.map((it) => it.course_id);
      const validObjectIds = courseIds
        .filter((id) => Types.ObjectId.isValid(id))
        .map((id) => new Types.ObjectId(id));

      const activeCourses = await this.courseModel.find({
        $or: [
          ...(validObjectIds.length > 0
            ? [{ _id: { $in: validObjectIds } }]
            : []),
          { slug: { $in: courseIds } },
        ],
      });

      const courseMap = new Map<string, CourseDocument>();
      activeCourses.forEach((course) => {
        courseMap.set(course._id.toString(), course);
        if (course.slug) courseMap.set(course.slug, course);
      });

      const updatedItems: CartItem[] = [];
      let hasChanges = false;

      for (const item of cart.items) {
        const liveCourse = courseMap.get(item.course_id);
        if (liveCourse) {
          const livePrice =
            typeof liveCourse.price === 'number'
              ? liveCourse.price
              : item.price || 0;
          const liveDiscountPrice =
            typeof liveCourse.discount_price === 'number'
              ? liveCourse.discount_price
              : item.discount_price || 0;
          const liveTitle = liveCourse.title || item.title;
          const liveThumbnail =
            liveCourse.thumbnail_url || item.thumbnail_url || '';
          const liveInstructor =
            liveCourse.author_name || item.instructor_name || '';

          if (
            item.price !== livePrice ||
            item.discount_price !== liveDiscountPrice ||
            item.title !== liveTitle ||
            item.thumbnail_url !== liveThumbnail
          ) {
            hasChanges = true;
          }

          updatedItems.push({
            course_id: liveCourse._id.toString(),
            title: liveTitle,
            thumbnail_url: liveThumbnail,
            instructor_name: liveInstructor,
            price: livePrice,
            discount_price: liveDiscountPrice,
            category: liveCourse.category,
            added_at: item.added_at || new Date(),
          });
        } else {
          hasChanges = true;
        }
      }

      const nextTotalAmount = this.calculateTotalAmount(updatedItems);
      if (
        hasChanges ||
        updatedItems.length !== cart.items.length ||
        cart.total_items !== updatedItems.length ||
        cart.total_amount !== nextTotalAmount
      ) {
        await this.cartModel.updateOne(
          { _id: cart._id, __v: cart.__v },
          {
            $set: {
              items: updatedItems,
              total_items: updatedItems.length,
              total_amount: nextTotalAmount,
            },
            $inc: { __v: 1 },
          },
        );
        cart.items = updatedItems;
        cart.total_items = updatedItems.length;
        cart.total_amount = nextTotalAmount;
      }
    }

    return cart;
  }

  async addToCart(userId: string, courseId: string) {
    if (!userId) {
      throw new UnauthorizedException(
        'Vui lòng đăng nhập để thêm khóa học vào giỏ hàng',
      );
    }
    if (await this.enrollmentService.checkVipStatus(userId)) {
      await this.clearCart(userId);
      throw new BadRequestException(
        'Tài khoản VIP đã có quyền học các khóa học, không cần thêm vào giỏ hàng.',
      );
    }
    const course = await this.findCourseByIdOrSlug(courseId);
    if (!course) {
      throw new NotFoundException(
        'Không tìm thấy khóa học để thêm vào giỏ hàng',
      );
    }

    await this.ensureCartDocument(userId);
    const cId = course._id.toString();
    const candidateIds = cId === courseId ? [cId] : [cId, courseId];

    const newItem: CartItem = {
      course_id: cId,
      title: course.title,
      thumbnail_url: course.thumbnail_url || '',
      instructor_name: course.author_name || '',
      price: course.price || 0,
      discount_price: course.discount_price || 0,
      category: course.category,
      added_at: new Date(),
    };

    const updated = await this.cartModel.findOneAndUpdate(
      {
        user_id: userId,
        'items.course_id': { $nin: candidateIds },
      },
      {
        $push: { items: newItem },
        $inc: { __v: 1 },
      },
      { new: true },
    );

    if (!updated) {
      throw new ConflictException('Khóa học này đã có trong giỏ hàng của bạn');
    }

    return this.syncCartTotals(updated);
  }

  async removeFromCart(userId: string, courseId: string) {
    if (!userId) {
      throw new UnauthorizedException(
        'Vui lòng đăng nhập để thao tác giỏ hàng',
      );
    }
    const course = await this.findCourseByIdOrSlug(courseId);
    const cId = course ? course._id.toString() : courseId;
    const candidateIds = cId === courseId ? [cId] : [cId, courseId];

    const updated = await this.cartModel.findOneAndUpdate(
      { user_id: userId },
      {
        $pull: { items: { course_id: { $in: candidateIds } } },
        $inc: { __v: 1 },
      },
      { new: true },
    );

    if (!updated) {
      throw new NotFoundException('Không tìm thấy giỏ hàng');
    }

    return this.syncCartTotals(updated);
  }

  async clearCart(userId: string) {
    const updated = await this.cartModel.findOneAndUpdate(
      { user_id: userId },
      {
        $set: {
          items: [],
          total_items: 0,
          total_amount: 0,
        },
        $inc: { __v: 1 },
      },
      { new: true },
    );
    if (updated) {
      return updated;
    }
    return { user_id: userId, items: [], total_amount: 0, total_items: 0 };
  }
}
