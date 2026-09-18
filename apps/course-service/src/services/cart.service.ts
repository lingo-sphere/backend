// Service quản lý giỏ hàng của học viên
import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { Course, CourseModel } from '@apps/course-service/src/schemas/course.schema';
import { Cart, CartModel } from '@apps/course-service/src/schemas/cart.schema';

@Injectable()
export class CartService {
  constructor(
    @InjectModel(Cart.name) private readonly cartModel: CartModel,
    @InjectModel(Course.name) private readonly courseModel: CourseModel,
  ) {}

  async getCart(userId: string) {
    if (!userId) {
      return {
        user_id: '',
        items: [],
        total_amount: 0,
        total_items: 0,
      };
    }
    let cart = await this.cartModel.findOne({ user_id: userId });
    if (!cart) {
      cart = await this.cartModel.create({
        user_id: userId,
        items: [],
        total_amount: 0,
        total_items: 0,
      });
      return cart;
    }

    if (cart.items && cart.items.length > 0) {
      const courseIds = cart.items.map((it) => it.course_id);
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

      for (const item of cart.items) {
        const liveCourse = courseMap.get(item.course_id);
        if (liveCourse) {
          const livePrice = typeof liveCourse.price === 'number' ? liveCourse.price : item.price || 0;
          const liveDiscountPrice = typeof liveCourse.discount_price === 'number' ? liveCourse.discount_price : item.discount_price || 0;
          const liveTitle = liveCourse.title || item.title;
          const liveThumbnail = liveCourse.thumbnail_url || item.thumbnail_url || '';
          const liveInstructor = liveCourse.author_name || item.instructor_name || 'LingoSphere Academic Team';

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

      if (hasChanges || updatedItems.length !== cart.items.length) {
        cart.items = updatedItems as any;
        cart.total_items = updatedItems.length;
        cart.total_amount = updatedItems.reduce((acc, it) => {
          const itPrice = it.discount_price && it.discount_price > 0 ? it.discount_price : it.price;
          return acc + (itPrice || 0);
        }, 0);
        await cart.save();
      }
    }

    return cart;
  }

  async addToCart(userId: string, courseId: string) {
    if (!userId) {
      throw new UnauthorizedException('Vui lòng đăng nhập để thêm khóa học vào giỏ hàng');
    }
    let course = null;
    if (Types.ObjectId.isValid(courseId)) {
      course = await this.courseModel.findById(courseId);
    }
    if (!course) {
      course = await this.courseModel.findOne({ slug: courseId });
    }
    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học để thêm vào giỏ hàng');
    }

    let cart = await this.cartModel.findOne({ user_id: userId });
    if (!cart) {
      cart = await this.cartModel.create({
        user_id: userId,
        items: [],
        total_amount: 0,
        total_items: 0,
      });
    }

    const cId = course._id.toString();
    const existingItem = cart.items.find((item) => item.course_id === cId || item.course_id === courseId);
    if (existingItem) {
      throw new ConflictException('Khóa học này đã có trong giỏ hàng của bạn');
    }

    cart.items.push({
      course_id: cId,
      title: course.title,
      thumbnail_url: course.thumbnail_url || '',
      instructor_name: course.author_name || 'LingoSphere Academic Team',
      price: course.price || 0,
      discount_price: course.discount_price || 0,
      category: course.category,
      added_at: new Date(),
    });

    cart.total_items = cart.items.length;
    cart.total_amount = cart.items.reduce((acc, it) => {
      const itPrice = it.discount_price && it.discount_price > 0 ? it.discount_price : it.price;
      return acc + itPrice;
    }, 0);

    await cart.save();
    return cart;
  }

  async removeFromCart(userId: string, courseId: string) {
    const cart = await this.cartModel.findOne({ user_id: userId });
    if (!cart) {
      throw new NotFoundException('Không tìm thấy giỏ hàng');
    }

    cart.items = cart.items.filter((item) => item.course_id !== courseId);
    cart.total_items = cart.items.length;
    cart.total_amount = cart.items.reduce((acc, it) => {
      const itPrice = it.discount_price && it.discount_price > 0 ? it.discount_price : it.price;
      return acc + itPrice;
    }, 0);

    await cart.save();
    return cart;
  }

  async clearCart(userId: string) {
    const cart = await this.cartModel.findOne({ user_id: userId });
    if (cart) {
      cart.items = [];
      cart.total_items = 0;
      cart.total_amount = 0;
      await cart.save();
      return cart;
    }
    return { user_id: userId, items: [], total_amount: 0, total_items: 0 };
  }
}
