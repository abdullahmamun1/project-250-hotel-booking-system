import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { Room, Booking, User, Review, PromoCode } from '../db/models';
import { authenticate, requireRole, AuthRequest } from '../middleware/auth';
import { z } from 'zod';
import { sendBookingCancelledEmail, sendBookingConfirmation, sendRefundInfoEmail } from '../services/email';

const router = Router();

const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    
    if (extname && mimetype) {
      return cb(null, true);
    }
    cb(new Error('Only image files are allowed'));
  },
});

router.use(authenticate);
router.use(requireRole('admin'));

const roomSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(10),
  category: z.enum(['Standard', 'Deluxe', 'Suite', 'Executive', 'Presidential', 'Family', 'Penthouse']),
  pricePerNight: z.number().positive(),
  capacity: z.number().int().positive(),
  roomNumber: z.string().min(1),
  images: z.array(z.string()).optional(),
  amenities: z.array(z.string()).optional(),
  isAvailable: z.boolean().optional(),
});

router.get('/room-stats', async (req: AuthRequest, res: Response) => {
  try {
    const rooms = await Room.find().lean();
    const occupiedBookings = await Booking.find({ status: 'checked_in' }).lean();
    
    const occupiedRoomIdsSet = new Set(
      occupiedBookings.map((b) => b.roomId.toString())
    );
    const occupiedRoomIds = Array.from(occupiedRoomIdsSet);

    const categories = ['Standard', 'Deluxe', 'Suite', 'Executive', 'Presidential', 'Family', 'Penthouse'];
    
    const statsByCategory = categories.map((category) => {
      const categoryRooms = rooms.filter((r) => r.category === category);
      const totalRooms = categoryRooms.length;
      const occupiedRooms = categoryRooms.filter((r) => occupiedRoomIdsSet.has(r._id.toString())).length;
      const availableRooms = categoryRooms.filter(
        (r) => r.isAvailable && !occupiedRoomIdsSet.has(r._id.toString())
      ).length;

      return {
        category,
        totalRooms,
        availableRooms,
        occupiedRooms,
      };
    });

    const totals = {
      totalRooms: rooms.length,
      availableRooms: rooms.filter((r) => r.isAvailable && !occupiedRoomIdsSet.has(r._id.toString())).length,
      occupiedRooms: occupiedRoomIdsSet.size,
    };

    res.json({ statsByCategory, totals, occupiedRoomIds });
  } catch (error) {
    console.error('Error fetching room stats:', error);
    res.status(500).json({ message: 'Failed to fetch room statistics' });
  }
});

router.get('/stats', async (req: AuthRequest, res: Response) => {
  try {
    const [totalRooms, totalBookings, revenueAgg, checkedInCount] = await Promise.all([
      Room.countDocuments(),
      Booking.countDocuments({ status: { $ne: 'cancelled' } }),
      Booking.aggregate([
        { $match: { paymentStatus: 'paid' } },
        { $group: { _id: null, total: { $sum: '$totalPrice' } } },
      ]),
      Booking.countDocuments({ status: 'checked_in' }),
    ]);

    const totalRevenue = revenueAgg[0]?.total || 0;
    const occupancyRate = totalRooms > 0 
      ? Math.round((checkedInCount / totalRooms) * 100) 
      : 0;

    res.json({
      totalRooms,
      totalBookings,
      totalRevenue,
      occupancyRate,
    });
  } catch (error) {
    console.error('Error fetching admin stats:', error);
    res.status(500).json({ message: 'Failed to fetch stats' });
  }
});

router.get('/rooms', async (req: AuthRequest, res: Response) => {
  try {
    const rooms = await Room.find().sort({ createdAt: -1 });
    res.json(rooms);
  } catch (error) {
    console.error('Error fetching rooms:', error);
    res.status(500).json({ message: 'Failed to fetch rooms' });
  }
});

router.post('/rooms', async (req: AuthRequest, res: Response) => {
  try {
    const data = roomSchema.parse(req.body);

    const existingRoom = await Room.findOne({ roomNumber: data.roomNumber });
    if (existingRoom) {
      return res.status(400).json({ message: 'Room number already exists' });
    }

    const room = new Room({
      ...data,
      images: data.images || [],
      amenities: data.amenities || [],
      isAvailable: data.isAvailable ?? true,
    });

    await room.save();
    res.status(201).json(room.toJSON());
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.errors[0].message });
    }
    console.error('Error creating room:', error);
    res.status(500).json({ message: 'Failed to create room' });
  }
});

router.put('/rooms/:id', async (req: AuthRequest, res: Response) => {
  try {
    const data = roomSchema.partial().parse(req.body);

    if (data.roomNumber) {
      const existingRoom = await Room.findOne({
        roomNumber: data.roomNumber,
        _id: { $ne: req.params.id },
      });
      if (existingRoom) {
        return res.status(400).json({ message: 'Room number already exists' });
      }
    }

    const room = await Room.findByIdAndUpdate(req.params.id, data, { new: true });
    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
    }

    res.json(room.toJSON());
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.errors[0].message });
    }
    console.error('Error updating room:', error);
    res.status(500).json({ message: 'Failed to update room' });
  }
});

router.delete('/rooms/:id', async (req: AuthRequest, res: Response) => {
  try {
    const activeBookings = await Booking.countDocuments({
      roomId: req.params.id,
      status: { $in: ['pending', 'confirmed', 'checked_in'] },
    });

    if (activeBookings > 0) {
      return res.status(400).json({ message: 'Cannot delete room with active bookings' });
    }

    const room = await Room.findByIdAndDelete(req.params.id);
    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting room:', error);
    res.status(500).json({ message: 'Failed to delete room' });
  }
});

router.post('/upload', upload.array('images', 5), async (req: Request, res: Response) => {
  try {
    const files = req.files as Express.Multer.File[];
    if (!files || files.length === 0) {
      return res.status(400).json({ message: 'No files uploaded' });
    }

    const urls = files.map((file) => `/uploads/${file.filename}`);
    res.json({ urls });
  } catch (error) {
    console.error('Error uploading files:', error);
    res.status(500).json({ message: 'Failed to upload files' });
  }
});

router.get('/bookings', async (req: AuthRequest, res: Response) => {
  try {
    const { limit = '50' } = req.query;
    
    const bookings = await Booking.find()
      .populate('userId', 'firstName lastName email phone')
      .populate('roomId', 'name roomNumber category images')
      .sort({ createdAt: -1 })
      .limit(Number(limit));

    const bookingsWithDetails = bookings.map((booking) => ({
      ...booking.toJSON(),
      user: booking.userId,
      room: booking.roomId,
    }));

    res.json(bookingsWithDetails);
  } catch (error) {
    console.error('Error fetching bookings:', error);
    res.status(500).json({ message: 'Failed to fetch bookings' });
  }
});

router.patch('/bookings/:id/status', async (req: AuthRequest, res: Response) => {
  try {
    const { status } = req.body;
    
    if (!['pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    const previousStatus = booking.status;

    // If cancelling from admin panel, apply cancellation accounting (fee/refund) as a best-effort policy.
    if (status === 'cancelled' && previousStatus !== 'cancelled') {
      const now = new Date();
      const checkInDate = new Date(booking.checkInDate);
      const hoursBeforeCheckIn = (checkInDate.getTime() - now.getTime()) / (1000 * 60 * 60);

      const amountPaid = booking.finalPrice || booking.totalPrice;
      let feeRate = 0;
      // Mirror user policy, but allow admin to force-cancel even inside 24h (refund becomes 0).
      if (hoursBeforeCheckIn < 24) feeRate = 1;
      else if (hoursBeforeCheckIn < 48) feeRate = 0.5;

      const cancellationFee = booking.paymentStatus === 'paid'
        ? Math.round(amountPaid * feeRate * 100) / 100
        : 0;
      const refundAmount = booking.paymentStatus === 'paid'
        ? Math.round((amountPaid - cancellationFee) * 100) / 100
        : 0;

      booking.status = 'cancelled';
      booking.cancelledAt = now;
      booking.cancellationFee = cancellationFee;
      booking.refundAmount = refundAmount;
      if (booking.paymentStatus === 'paid') {
        booking.paymentStatus = 'refunded';
      }

      await booking.save();

      // Email notifications (best-effort)
      try {
        const [user, room] = await Promise.all([
          User.findById(booking.userId),
          Room.findById(booking.roomId),
        ]);

        if (user && room) {
          await sendBookingCancelledEmail(user, booking, room);
          if (booking.paymentStatus === 'refunded' || booking.paymentStatus === 'paid') {
            await sendRefundInfoEmail(user, booking, room, {
              amountPaid,
              feeRate,
              cancellationFee,
              refundAmount,
            });
          }
        }
      } catch (emailError) {
        console.error('Failed to send admin cancellation/refund email:', emailError);
      }
    } else {
      booking.status = status;
      await booking.save();
    }

    // Send email when booking becomes confirmed via admin panel (manual confirmation)
    if (status === 'confirmed' && previousStatus !== 'confirmed') {
      try {
        const [user, room] = await Promise.all([
          User.findById(booking.userId),
          Room.findById(booking.roomId),
        ]);

        if (user && room) {
          await sendBookingConfirmation(user, booking, room);
        }
      } catch (emailError) {
        console.error('Failed to send admin confirmation email:', emailError);
      }
    }

    res.json(booking.toJSON());
  } catch (error) {
    console.error('Error updating booking status:', error);
    res.status(500).json({ message: 'Failed to update status' });
  }
});

// ============ PROMO CODE ROUTES ============
const promoCodeSchema = z.object({
  code: z.string().min(3).max(20),
  description: z.string().optional(),
  discountType: z.enum(['percentage', 'fixed']),
  discountValue: z.number().positive(),
  minBookingAmount: z.number().min(0).default(0),
  maxDiscountAmount: z.number().positive().optional(),
  validFrom: z.string().transform((str) => new Date(str)),
  validTo: z.string().transform((str) => new Date(str)),
  usageLimit: z.number().int().positive().optional(),
  isActive: z.boolean().default(true),
});

router.get('/promo-codes', async (req: AuthRequest, res: Response) => {
  try {
    const promoCodes = await PromoCode.find().sort({ createdAt: -1 });
    res.json(promoCodes);
  } catch (error) {
    console.error('Error fetching promo codes:', error);
    res.status(500).json({ message: 'Failed to fetch promo codes' });
  }
});

router.get('/promo-codes/:id', async (req: AuthRequest, res: Response) => {
  try {
    const promoCode = await PromoCode.findById(req.params.id);
    if (!promoCode) {
      return res.status(404).json({ message: 'Promo code not found' });
    }
    res.json(promoCode.toJSON());
  } catch (error) {
    console.error('Error fetching promo code:', error);
    res.status(500).json({ message: 'Failed to fetch promo code' });
  }
});

router.post('/promo-codes', async (req: AuthRequest, res: Response) => {
  try {
    const validation = promoCodeSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ 
        message: 'Validation failed', 
        errors: validation.error.errors 
      });
    }

    const data = validation.data;

    // Check if code already exists
    const existingCode = await PromoCode.findOne({ 
      code: data.code.toUpperCase() 
    });
    if (existingCode) {
      return res.status(400).json({ message: 'Promo code already exists' });
    }

    // Validate dates
    if (data.validTo <= data.validFrom) {
      return res.status(400).json({ message: 'End date must be after start date' });
    }

    // Validate percentage discount
    if (data.discountType === 'percentage' && data.discountValue > 100) {
      return res.status(400).json({ message: 'Percentage discount cannot exceed 100%' });
    }

    const promoCode = new PromoCode({
      ...data,
      code: data.code.toUpperCase(),
    });
    await promoCode.save();

    res.status(201).json(promoCode.toJSON());
  } catch (error) {
    console.error('Error creating promo code:', error);
    res.status(500).json({ message: 'Failed to create promo code' });
  }
});

router.put('/promo-codes/:id', async (req: AuthRequest, res: Response) => {
  try {
    const validation = promoCodeSchema.partial().safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ 
        message: 'Validation failed', 
        errors: validation.error.errors 
      });
    }

    const data = validation.data;

    // Check if new code already exists (if code is being updated)
    if (data.code) {
      const existingCode = await PromoCode.findOne({ 
        code: data.code.toUpperCase(),
        _id: { $ne: req.params.id }
      });
      if (existingCode) {
        return res.status(400).json({ message: 'Promo code already exists' });
      }
      data.code = data.code.toUpperCase();
    }

    // Validate percentage discount
    if (data.discountType === 'percentage' && data.discountValue && data.discountValue > 100) {
      return res.status(400).json({ message: 'Percentage discount cannot exceed 100%' });
    }

    const promoCode = await PromoCode.findByIdAndUpdate(
      req.params.id,
      data,
      { new: true }
    );

    if (!promoCode) {
      return res.status(404).json({ message: 'Promo code not found' });
    }

    res.json(promoCode.toJSON());
  } catch (error) {
    console.error('Error updating promo code:', error);
    res.status(500).json({ message: 'Failed to update promo code' });
  }
});

router.delete('/promo-codes/:id', async (req: AuthRequest, res: Response) => {
  try {
    const promoCode = await PromoCode.findByIdAndDelete(req.params.id);
    if (!promoCode) {
      return res.status(404).json({ message: 'Promo code not found' });
    }
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting promo code:', error);
    res.status(500).json({ message: 'Failed to delete promo code' });
  }
});

router.patch('/promo-codes/:id/toggle', async (req: AuthRequest, res: Response) => {
  try {
    const promoCode = await PromoCode.findById(req.params.id);
    if (!promoCode) {
      return res.status(404).json({ message: 'Promo code not found' });
    }

    promoCode.isActive = !promoCode.isActive;
    await promoCode.save();

    res.json(promoCode.toJSON());
  } catch (error) {
    console.error('Error toggling promo code:', error);
    res.status(500).json({ message: 'Failed to toggle promo code' });
  }
});

export default router;
