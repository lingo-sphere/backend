// Service quản lý danh sách khóa học yêu thích của học viên bằng các thao tác MongoDB nguyên tử tránh xung đột phiên bản.
import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import {
  Course,
  CourseDocument,
  CourseModel,
} from '@apps/course-service/src/schemas/course.schema';
import {
  Wishlist,
  WishlistDocument,
  WishlistItem,
  WishlistModel,
} from '@apps/course-service/src/schemas/wishlist.schema';

@Injectable()
export class WishlistService {
  constructor(
    @InjectModel(Wishlist.name) private readonly wishlistModel: WishlistModel,
    @InjectModel(Course.name) private readonly courseModel: CourseModel,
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

  private async ensureWishlistDocument(
    userId: string,
  ): Promise<WishlistDocument> {
    try {
      const doc = await this.wishlistModel.findOneAndUpdate(
        { user_id: userId },
        {
          $setOnInsert: {
            user_id: userId,
            items: [],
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

    const existing = await this.wishlistModel.findOne({ user_id: userId });
    if (!existing) {
      throw new NotFoundException('Không thể khởi tạo danh sách yêu thích');
    }
    return existing;
  }

  private buildWishlistItem(course: CourseDocument): WishlistItem {
    return {
      course_id: course._id.toString(),
      title: course.title,
      thumbnail_url: course.thumbnail_url || '',
      instructor_name: course.author_name || '',
      price: course.price || 0,
      discount_price: course.discount_price || 0,
      category: course.category,
      added_at: new Date(),
    };
  }

  private async syncTotalItems(
    doc: WishlistDocument,
  ): Promise<WishlistDocument> {
    const nextTotal = doc.items.length;
    await this.wishlistModel.updateOne(
      { _id: doc._id, __v: doc.__v },
      { $set: { total_items: nextTotal } },
    );
    doc.total_items = nextTotal;
    return doc;
  }

  async getWishlist(userId: string) {
    if (!userId) {
      return {
        user_id: '',
        items: [],
        total_items: 0,
      };
    }

    const wishlist = await this.ensureWishlistDocument(userId);

    if (wishlist.items && wishlist.items.length > 0) {
      const courseIds = wishlist.items.map((it) => it.course_id);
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

      const updatedItems: WishlistItem[] = [];
      let hasChanges = false;

      for (const item of wishlist.items) {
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
            item.thumbnail_url !== liveThumbnail ||
            item.instructor_name !== liveInstructor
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
          updatedItems.push(item);
        }
      }

      if (hasChanges || wishlist.total_items !== updatedItems.length) {
        await this.wishlistModel.updateOne(
          { _id: wishlist._id, __v: wishlist.__v },
          {
            $set: {
              items: updatedItems,
              total_items: updatedItems.length,
            },
            $inc: { __v: 1 },
          },
        );
        wishlist.items = updatedItems;
        wishlist.total_items = updatedItems.length;
      }
    }

    return wishlist;
  }

  async addToWishlist(userId: string, courseId: string) {
    if (!userId) {
      throw new UnauthorizedException(
        'Vui lòng đăng nhập để lưu khóa học vào danh sách yêu thích',
      );
    }
    const course = await this.findCourseByIdOrSlug(courseId);
    if (!course) {
      throw new NotFoundException(
        'Không tìm thấy khóa học để thêm vào danh sách yêu thích',
      );
    }

    await this.ensureWishlistDocument(userId);
    const cId = course._id.toString();
    const candidateIds = cId === courseId ? [cId] : [cId, courseId];
    const newItem = this.buildWishlistItem(course);

    const updated = await this.wishlistModel.findOneAndUpdate(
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

    if (updated) {
      return this.syncTotalItems(updated);
    }

    const current = await this.ensureWishlistDocument(userId);
    return this.syncTotalItems(current);
  }

  async removeFromWishlist(userId: string, courseId: string) {
    if (!userId) {
      throw new UnauthorizedException(
        'Vui lòng đăng nhập để thao tác danh sách yêu thích',
      );
    }
    const course = await this.findCourseByIdOrSlug(courseId);
    const cId = course ? course._id.toString() : courseId;
    const candidateIds = cId === courseId ? [cId] : [cId, courseId];

    const updated = await this.wishlistModel.findOneAndUpdate(
      { user_id: userId },
      {
        $pull: { items: { course_id: { $in: candidateIds } } },
        $inc: { __v: 1 },
      },
      { new: true },
    );

    if (!updated) {
      throw new NotFoundException('Không tìm thấy danh sách yêu thích');
    }

    return this.syncTotalItems(updated);
  }

  async toggleWishlist(userId: string, courseId: string) {
    if (!userId) {
      throw new UnauthorizedException(
        'Vui lòng đăng nhập để lưu khóa học vào danh sách yêu thích',
      );
    }
    const course = await this.findCourseByIdOrSlug(courseId);
    if (!course) {
      throw new NotFoundException(
        'Không tìm thấy khóa học để thao tác yêu thích',
      );
    }

    await this.ensureWishlistDocument(userId);
    const cId = course._id.toString();
    const candidateIds = cId === courseId ? [cId] : [cId, courseId];

    const removed = await this.wishlistModel.findOneAndUpdate(
      {
        user_id: userId,
        'items.course_id': { $in: candidateIds },
      },
      {
        $pull: { items: { course_id: { $in: candidateIds } } },
        $inc: { __v: 1 },
      },
      { new: true },
    );

    if (removed) {
      const wishlist = await this.syncTotalItems(removed);
      return { is_wishlisted: false, wishlist };
    }

    const newItem = this.buildWishlistItem(course);
    const added = await this.wishlistModel.findOneAndUpdate(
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

    if (added) {
      const wishlist = await this.syncTotalItems(added);
      return { is_wishlisted: true, wishlist };
    }

    const latest = await this.ensureWishlistDocument(userId);
    const wishlist = await this.syncTotalItems(latest);
    const isWishlisted = wishlist.items.some((item) =>
      candidateIds.includes(item.course_id),
    );
    return { is_wishlisted: isWishlisted, wishlist };
  }
}
