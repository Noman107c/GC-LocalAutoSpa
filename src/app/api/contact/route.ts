
import { NextResponse } from "next/server";
import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_EMAIL_SECRET_KEY ?? "");

const ContactStatus = {
  NEW: "new",
  READ: "read",
  REPLIED: "replied",
  ARCHIVED: "archived",
};

// Simple counter for ID generation (in production, use database auto-increment)
let contactCounter = 1;

// Email template for admin notification
const getAdminContactEmailTemplate = (contactData: any) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>New Contact Message - ${contactData.id}</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
  <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
    <h2 style="color: #000;">New Contact Message Received</h2>
    <p><strong>ID:</strong> ${contactData.id}</p>
    <p><strong>Name:</strong> ${contactData.name}</p>
    <p><strong>Email:</strong> ${contactData.email}</p>
    <p><strong>Message:</strong></p>
    <div style="background: #f5f5f5; padding: 15px; border-radius: 5px; margin: 10px 0;">
      ${contactData.message.replace(/\n/g, '<br>')}
    </div>
    <p><strong>Received:</strong> ${contactData.createdAt.toLocaleString()}</p>
    <p><strong>Web Name:</strong> ${contactData.webName}</p>
    <p><strong>Status:</strong> ${contactData.status}</p>
  </div>
</body>
</html>
`;

// Email template for user confirmation
const getUserContactEmailTemplate = (contactData: any) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Contact Message Received - Local Auto Spa</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
  <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
    <h2 style="color: #000;">Thank you for contacting Local Auto Spa!</h2>
    <p>Dear ${contactData.name},</p>
    <p>We have received your message and will get back to you as soon as possible.</p>
    <p><strong>Your Message ID:</strong> ${contactData.id}</p>
    <p><strong>Message:</strong></p>
    <div style="background: #f5f5f5; padding: 15px; border-radius: 5px; margin: 10px 0;">
      ${contactData.message.replace(/\n/g, '<br>')}
    </div>
    <p>If you have any urgent questions, please call us at (555) 555-5555.</p>
    <p>Best regards,<br>Local Auto Spa Team</p>
  </div>
</body>
</html>
`;

export async function POST(req: Request) {
  try {
    const { name, email, message } = await req.json();

    // Validate required fields
    if (!name || !email || !message) {
      return NextResponse.json(
        { success: false, error: "Name, email, and message are required." },
        { status: 400 }
      );
    }

    // Generate ID starting from LAS-1
    const id = `LAS-${Math.floor(Math.random() * 1000000) + 1}`;

    // Create contact message object according to schema
    const contactMessage = {
      id,
      name: name.trim(),
      email: email.trim(),
      message: message.trim(),
      webName: "Local Auto Spa", // Default web name for multi-site support
      status: ContactStatus.NEW,
      repliedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // Load env vars safely
    const from = (process.env.FROM_EMAIL ?? "onboarding@resend.dev").trim();
    const admin = (process.env.ADMIN_EMAIL ?? "nomanirshad0324@gmail.com").trim();

    // Send admin notification email
    let adminResult = null;
    let userResult = null;

    try {
      const adminPromise = resend.emails.send({
        from,
        to: admin,
        subject: `📩 New Contact Message - ${contactMessage.id}`,
        html: getAdminContactEmailTemplate(contactMessage),
      });

      // Send user confirmation email
      const userPromise = resend.emails.send({
        from,
        to: contactMessage.email.trim(),
        subject: "✅ Message Received - Local Auto Spa",
        html: getUserContactEmailTemplate(contactMessage),
      });

      [adminResult, userResult] = await Promise.all([adminPromise, userPromise]);
    } catch (emailError) {
      console.error("Email sending failed:", emailError);
      // Continue with success response even if emails fail
    }

    // Send to external dashboard API for logging
    try {
      const dashboardResponse = await fetch("https://car-detailling-dashboard.vercel.app/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: contactMessage.name,
          email: contactMessage.email,
          message: contactMessage.message,
          webName: "Local Auto Spa",
        }),
      });

      if (!dashboardResponse.ok) {
        console.error("Failed to send to dashboard:", await dashboardResponse.text());
        // Continue anyway, don't fail the request
      }
    } catch (error) {
      console.error("Error sending to dashboard:", error);
      // Continue anyway
    }

    console.log("Contact form submission:", contactMessage);

    return NextResponse.json({
      success: true,
      message: "Contact message sent successfully.",
      data: contactMessage,
      emails: { admin: adminResult, user: userResult },
    });
  } catch (error: any) {
    console.error("❌ Contact API error:", error);
    return NextResponse.json(
      { success: false, error: error.message ?? "Failed to send contact message." },
      { status: 500 }
    );
  }
}
