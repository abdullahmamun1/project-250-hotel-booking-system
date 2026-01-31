import nodemailer from 'nodemailer';
import { IBooking } from '../db/models/Booking';
import { IRoom } from '../db/models/Room';
import { IUser } from '../db/models/User';

let transporter: nodemailer.Transporter | null = null;

function getTransporter() {
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const smtpHost = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const smtpPort = parseInt(process.env.SMTP_PORT || '587', 10);
  const smtpSecure = (process.env.SMTP_SECURE || 'false').toLowerCase() === 'true';
  
  if (!smtpUser || !smtpPass) {
    return null;
  }
  
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });
  }
  
  return transporter;
}

export async function sendBookingConfirmation(
  user: IUser,
  booking: IBooking,
  room: IRoom
): Promise<void> {
  const checkIn = new Date(booking.checkInDate).toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  
  const checkOut = new Date(booking.checkOutDate).toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const mailOptions = {
    from: process.env.SMTP_FROM || '"Grand Horizon Hotel" <no-reply@grandhorizon.com>',
    to: user.email,
    subject: 'Booking Confirmation - Grand Horizon Hotel',
    html: `
      <div style="font-family: 'Helvetica Neue', Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="text-align: center; padding: 20px; background: linear-gradient(135deg, #1a365d 0%, #2563eb 100%); border-radius: 12px 12px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 28px;">Grand Horizon Hotel</h1>
          <p style="color: rgba(255,255,255,0.9); margin-top: 8px;">Your Booking is Confirmed!</p>
        </div>
        
        <div style="background: #f8fafc; padding: 30px; border-radius: 0 0 12px 12px;">
          <h2 style="color: #1a365d; margin-top: 0;">Hello ${user.firstName},</h2>
          
          <p style="color: #475569; line-height: 1.6;">
            Thank you for choosing Grand Horizon Hotel. We're excited to welcome you!
          </p>
          
          <div style="background: white; border-radius: 8px; padding: 20px; margin: 20px 0; border: 1px solid #e2e8f0;">
            <h3 style="color: #1a365d; margin-top: 0;">Booking Details</h3>
            
            <table style="width: 100%; border-collapse: collapse;">
              <tr>
                <td style="padding: 8px 0; color: #64748b;">Room</td>
                <td style="padding: 8px 0; color: #1e293b; font-weight: 500; text-align: right;">
                  ${room.name} (${room.category})
                </td>
              </tr>
              <tr>
                <td style="padding: 8px 0; color: #64748b;">Room Number</td>
                <td style="padding: 8px 0; color: #1e293b; font-weight: 500; text-align: right;">
                  ${room.roomNumber}
                </td>
              </tr>
              <tr>
                <td style="padding: 8px 0; color: #64748b;">Check-in</td>
                <td style="padding: 8px 0; color: #1e293b; font-weight: 500; text-align: right;">
                  ${checkIn}
                </td>
              </tr>
              <tr>
                <td style="padding: 8px 0; color: #64748b;">Check-out</td>
                <td style="padding: 8px 0; color: #1e293b; font-weight: 500; text-align: right;">
                  ${checkOut}
                </td>
              </tr>
              <tr>
                <td style="padding: 8px 0; color: #64748b;">Guests</td>
                <td style="padding: 8px 0; color: #1e293b; font-weight: 500; text-align: right;">
                  ${booking.guestCount}
                </td>
              </tr>
              <tr style="border-top: 1px solid #e2e8f0;">
                <td style="padding: 12px 0; color: #1a365d; font-weight: 600;">Total Amount</td>
                <td style="padding: 12px 0; color: #1a365d; font-weight: 600; text-align: right; font-size: 18px;">
                  $${booking.totalPrice}
                </td>
              </tr>
            </table>
          </div>
          
          ${booking.specialRequests ? `
            <div style="background: #fffbeb; border-radius: 8px; padding: 15px; margin: 20px 0; border-left: 4px solid #f59e0b;">
              <strong style="color: #92400e;">Special Requests:</strong>
              <p style="color: #78350f; margin: 8px 0 0 0;">${booking.specialRequests}</p>
            </div>
          ` : ''}
          
          <div style="background: #f0fdf4; border-radius: 8px; padding: 15px; margin: 20px 0;">
            <h4 style="color: #166534; margin: 0 0 8px 0;">Important Information</h4>
            <ul style="color: #15803d; margin: 0; padding-left: 20px; line-height: 1.6;">
              <li>Check-in time: 3:00 PM</li>
              <li>Check-out time: 11:00 AM</li>
              <li>Please bring a valid ID for check-in</li>
            </ul>
          </div>
          
          <p style="color: #475569; line-height: 1.6;">
            If you have any questions or need to modify your booking, please don't hesitate to contact us.
          </p>
          
          <p style="color: #475569; margin-bottom: 0;">
            We look forward to welcoming you!<br>
            <strong style="color: #1a365d;">The Grand Horizon Team</strong>
          </p>
        </div>
        
        <div style="text-align: center; padding: 20px; color: #94a3b8; font-size: 12px;">
          <p>123 Ocean Drive, Paradise Bay, CA 90210</p>
          <p>Phone: +1 (555) 123-4567 | Email: info@grandhorizon.com</p>
        </div>
      </div>
    `,
  };

  try {
    const mailTransporter = getTransporter();
    
    if (!mailTransporter) {
      console.log('Email not configured (SMTP_USER/SMTP_PASS not set) - skipping email notification');
      return;
    }
    
    // Verify connection lazily (first send). If credentials are wrong, this will throw.
    await mailTransporter.sendMail(mailOptions);
    console.log('Booking confirmation email sent to:', user.email);
  } catch (error) {
    console.error('Failed to send booking confirmation email:', error);
  }
}

function formatLongDate(date: Date | string) {
  return new Date(date).toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function money(amount: number | undefined | null) {
  const n = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
  return `$${n.toFixed(2)}`;
}

export async function sendBookingCancelledEmail(
  user: IUser,
  booking: IBooking,
  room: IRoom
): Promise<void> {
  const checkIn = formatLongDate(booking.checkInDate);
  const checkOut = formatLongDate(booking.checkOutDate);
  const cancelledAt = booking.cancelledAt ? formatLongDate(booking.cancelledAt) : formatLongDate(new Date());

  const mailOptions = {
    from: process.env.SMTP_FROM || '"Grand Horizon Hotel" <no-reply@grandhorizon.com>',
    to: user.email,
    subject: 'Booking Cancelled - Grand Horizon Hotel',
    html: `
      <div style="font-family: 'Helvetica Neue', Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="text-align: center; padding: 20px; background: linear-gradient(135deg, #7f1d1d 0%, #ef4444 100%); border-radius: 12px 12px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 28px;">Grand Horizon Hotel</h1>
          <p style="color: rgba(255,255,255,0.9); margin-top: 8px;">Your Booking Was Cancelled</p>
        </div>

        <div style="background: #f8fafc; padding: 30px; border-radius: 0 0 12px 12px;">
          <h2 style="color: #1a365d; margin-top: 0;">Hello ${user.firstName},</h2>

          <p style="color: #475569; line-height: 1.6;">
            This email confirms that your booking has been cancelled.
          </p>

          <div style="background: white; border-radius: 8px; padding: 20px; margin: 20px 0; border: 1px solid #e2e8f0;">
            <h3 style="color: #1a365d; margin-top: 0;">Cancelled Booking Details</h3>

            <table style="width: 100%; border-collapse: collapse;">
              <tr>
                <td style="padding: 8px 0; color: #64748b;">Booking ID</td>
                <td style="padding: 8px 0; color: #1e293b; font-weight: 500; text-align: right;">${booking._id}</td>
              </tr>
              <tr>
                <td style="padding: 8px 0; color: #64748b;">Room</td>
                <td style="padding: 8px 0; color: #1e293b; font-weight: 500; text-align: right;">${room.name} (${room.category})</td>
              </tr>
              <tr>
                <td style="padding: 8px 0; color: #64748b;">Room Number</td>
                <td style="padding: 8px 0; color: #1e293b; font-weight: 500; text-align: right;">${room.roomNumber}</td>
              </tr>
              <tr>
                <td style="padding: 8px 0; color: #64748b;">Check-in</td>
                <td style="padding: 8px 0; color: #1e293b; font-weight: 500; text-align: right;">${checkIn}</td>
              </tr>
              <tr>
                <td style="padding: 8px 0; color: #64748b;">Check-out</td>
                <td style="padding: 8px 0; color: #1e293b; font-weight: 500; text-align: right;">${checkOut}</td>
              </tr>
              <tr>
                <td style="padding: 8px 0; color: #64748b;">Cancelled On</td>
                <td style="padding: 8px 0; color: #1e293b; font-weight: 500; text-align: right;">${cancelledAt}</td>
              </tr>
            </table>
          </div>

          <p style="color: #475569; line-height: 1.6; margin-bottom: 0;">
            If you believe this was a mistake, please contact our support team.
          </p>
        </div>

        <div style="text-align: center; padding: 20px; color: #94a3b8; font-size: 12px;">
          <p>123 Ocean Drive, Paradise Bay, CA 90210</p>
          <p>Phone: +1 (555) 123-4567 | Email: info@grandhorizon.com</p>
        </div>
      </div>
    `,
  };

  try {
    const mailTransporter = getTransporter();
    if (!mailTransporter) {
      console.log('Email not configured (SMTP_USER/SMTP_PASS not set) - skipping email notification');
      return;
    }
    await mailTransporter.sendMail(mailOptions);
    console.log('Booking cancelled email sent to:', user.email);
  } catch (error) {
    console.error('Failed to send booking cancelled email:', error);
  }
}

export async function sendRefundInfoEmail(
  user: IUser,
  booking: IBooking,
  room: IRoom,
  details: { amountPaid: number; feeRate: number; cancellationFee: number; refundAmount: number }
): Promise<void> {
  const checkIn = formatLongDate(booking.checkInDate);
  const checkOut = formatLongDate(booking.checkOutDate);
  const cancelledAt = booking.cancelledAt ? formatLongDate(booking.cancelledAt) : formatLongDate(new Date());

  const refundRate = Math.max(0, Math.min(1, 1 - (details.feeRate || 0)));
  const refundPercent = Math.round(refundRate * 100);

  const mailOptions = {
    from: process.env.SMTP_FROM || '"Grand Horizon Hotel" <no-reply@grandhorizon.com>',
    to: user.email,
    subject: 'Refund Information - Grand Horizon Hotel',
    html: `
      <div style="font-family: 'Helvetica Neue', Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="text-align: center; padding: 20px; background: linear-gradient(135deg, #065f46 0%, #22c55e 100%); border-radius: 12px 12px 0 0;">
          <h1 style="color: white; margin: 0; font-size: 28px;">Grand Horizon Hotel</h1>
          <p style="color: rgba(255,255,255,0.9); margin-top: 8px;">Refund Summary</p>
        </div>

        <div style="background: #f8fafc; padding: 30px; border-radius: 0 0 12px 12px;">
          <h2 style="color: #1a365d; margin-top: 0;">Hello ${user.firstName},</h2>

          <p style="color: #475569; line-height: 1.6;">
            Here are the refund details for your cancelled booking.
          </p>

          <div style="background: white; border-radius: 8px; padding: 20px; margin: 20px 0; border: 1px solid #e2e8f0;">
            <h3 style="color: #1a365d; margin-top: 0;">Refund Details</h3>

            <table style="width: 100%; border-collapse: collapse;">
              <tr>
                <td style="padding: 8px 0; color: #64748b;">Room</td>
                <td style="padding: 8px 0; color: #1e293b; font-weight: 500; text-align: right;">${room.name} (${room.category})</td>
              </tr>
              <tr>
                <td style="padding: 8px 0; color: #64748b;">Dates</td>
                <td style="padding: 8px 0; color: #1e293b; font-weight: 500; text-align: right;">${checkIn} → ${checkOut}</td>
              </tr>
              <tr>
                <td style="padding: 8px 0; color: #64748b;">Cancelled On</td>
                <td style="padding: 8px 0; color: #1e293b; font-weight: 500; text-align: right;">${cancelledAt}</td>
              </tr>
              <tr style="border-top: 1px solid #e2e8f0;">
                <td style="padding: 10px 0; color: #64748b;">Amount Paid</td>
                <td style="padding: 10px 0; color: #0f172a; font-weight: 600; text-align: right;">${money(details.amountPaid)}</td>
              </tr>
              <tr>
                <td style="padding: 10px 0; color: #64748b;">Cancellation Fee</td>
                <td style="padding: 10px 0; color: #b91c1c; font-weight: 600; text-align: right;">-${money(details.cancellationFee)}</td>
              </tr>
              <tr>
                <td style="padding: 10px 0; color: #64748b;">Refund Rate</td>
                <td style="padding: 10px 0; color: #0f172a; font-weight: 600; text-align: right;">${refundPercent}%</td>
              </tr>
              <tr style="border-top: 1px solid #e2e8f0;">
                <td style="padding: 12px 0; color: #065f46; font-weight: 700;">Refund Amount</td>
                <td style="padding: 12px 0; color: #065f46; font-weight: 700; text-align: right; font-size: 18px;">${money(details.refundAmount)}</td>
              </tr>
            </table>
          </div>

          <div style="background: #eff6ff; border-radius: 8px; padding: 15px; margin: 20px 0; border-left: 4px solid #2563eb;">
            <strong style="color: #1e40af;">Note:</strong>
            <p style="color: #1e3a8a; margin: 8px 0 0 0; line-height: 1.6;">
              Refunds are processed back to your original payment method. Depending on your bank, this may take 3–7 business days.
            </p>
          </div>

          <p style="color: #475569; margin-bottom: 0;">
            If you have questions, reply to this email or contact support.<br>
            <strong style="color: #1a365d;">The Grand Horizon Team</strong>
          </p>
        </div>

        <div style="text-align: center; padding: 20px; color: #94a3b8; font-size: 12px;">
          <p>123 Ocean Drive, Paradise Bay, CA 90210</p>
          <p>Phone: +1 (555) 123-4567 | Email: info@grandhorizon.com</p>
        </div>
      </div>
    `,
  };

  try {
    const mailTransporter = getTransporter();
    if (!mailTransporter) {
      console.log('Email not configured (SMTP_USER/SMTP_PASS not set) - skipping email notification');
      return;
    }
    await mailTransporter.sendMail(mailOptions);
    console.log('Refund info email sent to:', user.email);
  } catch (error) {
    console.error('Failed to send refund info email:', error);
  }
}
