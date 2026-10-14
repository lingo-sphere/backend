// Service quản lý danh sách khóa học yêu thích của học viên
import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { Course, CourseModel } from '@apps/course-service/src/schemas/course.schema';
import { Wishlist, WishlistModel } from '@apps/course-service/src/schemas/wishlist.schema';

@Injectable()
export class WishlistService {
  constructor(
    @InjectModel(Wishlist.name) private readonly wishlistModel: WishlistModel,
    @InjectModel(Course.name) private readonly courseModel: CourseModel,
  ) {}

  async getWishlist(userId: string) {
    if (!userId) {
      return {
        user_id: '',
        items: [],
        total_items: 0,
      };
    }
    let wishlist = await this.wishlistModel.findOne({ user_id: userId });
    if (!wishlist) {
      wishlist = await this.wishlistModel.create({
        user_id: userId,
        items: [],
        total_items: 0,
      });
      return wishlist;
    }

    if (wishlist.items && wishlist.items.length > 0) {
      const courseIds = wishlist.items.map((it) => it.course_id);
      const validObjectIds = courseIds
        .filter((id) => Types.ObjectId.isValid(id))
        .map((id) => new Types.ObjectId(id));

      const activeCourses = await this.courseModel.find({
        $or: [
          ...(validObjectIds.length > 0 ? [{ _id: { $in: validObjectIds } }] : []),
          { slug: { $in: courseIds } },
        ],
      });

      const courseMap = new Map<string, any>();
      activeCourses.forEach((c: any) => {
        courseMap.set(c._id.toString(), c);
        if (c.slug) courseMap.set(c.slug, c);
      });

      const updatedItems = [];
      let hasChanges = false;

      for (const item of wishlist.items) {
        const liveCourse = courseMap.get(item.course_id);
        if (liveCourse) {
          const livePrice = typeof liveCourse.price === 'number' ? liveCourse.price : item.price || 0;
          const liveDiscountPrice = typeof liveCourse.discount_price === 'number' ? liveCourse.discount_price : item.discount_price || 0;
          const liveTitle = liveCourse.title || item.title;
          const liveThumbnail = liveCourse.thumbnail_url || item.thumbnail_url || '';
          const liveInstructor = liveCourse.author_name || item.instructor_name || '';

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

      if (hasChanges) {
        wishlist.items = updatedItems;
        wishlist.total_items = updatedItems.length;
        await wishlist.save();
      }
    }

    return wishlist;
  }

  async addToWishlist(userId: string, courseId: string) {
    if (!userId) {
      throw new UnauthorizedException('Vui lòng đăng nhập để lưu khóa học vào danh sách yêu thích');
    }
    let course = null;
    if (Types.ObjectId.isValid(courseId)) {
      course = await this.courseModel.findById(courseId);
    }
    if (!course) {
      course = await this.courseModel.findOne({ slug: courseId });
    }
    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học để thêm vào danh sách yêu thích');
    }

    let wishlist = await this.wishlistModel.findOne({ user_id: userId });
    if (!wishlist) {
      wishlist = await this.wishlistModel.create({
        user_id: userId,
        items: [],
        total_items: 0,
      });
    }

    const cId = course._id.toString();
    const existing = wishlist.items.find((item) => item.course_id === cId || item.course_id === courseId);
    if (!existing) {
      wishlist.items.push({
        course_id: cId,
        title: course.title,
        thumbnail_url: course.thumbnail_url || '',
        instructor_name: course.author_name || '',
        price: course.price || 0,
        discount_price: course.discount_price || 0,
        category: course.category,
        added_at: new Date(),
      });
      wishlist.total_items = wishlist.items.length;
      await wishlist.save();
    }
    return wishlist;
  }

  async removeFromWishlist(userId: string, courseId: string) {
    const wishlist = await this.wishlistModel.findOne({ user_id: userId });
    if (!wishlist) {
      throw new NotFoundException('Không tìm thấy danh sách yêu thích');
    }

    wishlist.items = wishlist.items.filter((item) => item.course_id !== courseId);
    wishlist.total_items = wishlist.items.length;
    await wishlist.save();
    return wishlist;
  }

  async toggleWishlist(userId: string, courseId: string) {
    if (!userId) {
      throw new UnauthorizedException('Vui lòng đăng nhập để lưu khóa học vào danh sách yêu thích');
    }
    let course = null;
    if (Types.ObjectId.isValid(courseId)) {
      course = await this.courseModel.findById(courseId);
    }
    if (!course) {
      course = await this.courseModel.findOne({ slug: courseId });
    }
    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học để thao tác yêu thích');
    }

    let wishlist = await this.wishlistModel.findOne({ user_id: userId });
    if (!wishlist) {
      wishlist = await this.wishlistModel.create({
        user_id: userId,
        items: [],
        total_items: 0,
      });
    }

    const cId = course._id.toString();
    const existingIndex = wishlist.items.findIndex((item) => item.course_id === cId || item.course_id === courseId);
    let isWishlisted = false;

    if (existingIndex > -1) {
      wishlist.items.splice(existingIndex, 1);
      isWishlisted = false;
    } else {
      wishlist.items.push({
        course_id: cId,
        title: course.title,
        thumbnail_url: course.thumbnail_url || '',
        instructor_name: course.author_name || '',
        price: course.price || 0,
        discount_price: course.discount_price || 0,
        category: course.category,
        added_at: new Date(),
      });
      isWishlisted = true;
    }

    wishlist.total_items = wishlist.items.length;
    await wishlist.save();
    return { is_wishlisted: isWishlisted, wishlist };
  }
}
