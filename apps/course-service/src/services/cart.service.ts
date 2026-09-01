/**
 * @file cart.service.ts
 * @description Service quản lý giỏ hàng của học viên
 */

import { ConflictException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { Course, CourseModel } from '@apps/course-service/src/schemas/course.schema';
import { Cart, CartModel } from '@apps/course-service/src/schemas/cart.schema';

@Injectable()
export class CartService {
  private readonly logger = new Logger(CartService.name);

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
