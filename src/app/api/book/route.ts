// app/api/send/route.ts
import { NextResponse } from "next/server";
import { Resend } from "resend";
import { getAdminEmailTemplate, getUserEmailTemplate } from "@/utils/email";

const resend = new Resend(process.env.RESEND_EMAIL_SECRET_KEY ?? "");

interface BookingBody {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  date: string;
  timeSlot?: string;
  vehicleType?: string;
  vehicleMake?: string;
  vehicleModel?: string;
  vehicleYear?: string;
  vehicleColor?: string;
  vehicleLength?: string;
  selectedServices?: any[];
  additionalServices?: string[];
  notes?: string;
  totalPrice?: number;
  promoCode?: string;
  packageType?: string;
  serviceCategory?: string;
  extraService?: string[];
  windowtintingPackages?: string[];
  ceramiccoatingPackageType?: string;
}

export async function POST(req: Request) {
  try {
    const body: BookingBody = await req.json();

    // ✅ Validate required fields
    if (!body.email || !body.firstName || !body.lastName || !body.date) {
      return NextResponse.json(
        { success: false, error: "Missing required booking details." },
        { status: 400 }
      );
    }

    // ✅ Ensure consistent date format
    const bookingDate = new Date(body.date);
    if (isNaN(bookingDate.getTime())) {
      return NextResponse.json(
        { success: false, error: "Invalid booking date format." },
        { status: 400 }
      );
    }
    body.date = bookingDate.toISOString();

    // ✅ Construct selectedServices array from form data
    const selectedServices: {serviceType: string, package: string}[] = [];
    if (body.packageType) {
      selectedServices.push({
        serviceType: body.serviceCategory || "detailing",
        package: body.packageType
      });
    }
    if (body.extraService?.includes("windowtinting") && body.windowtintingPackages) {
      body.windowtintingPackages.forEach((pkg: string) => {
        selectedServices.push({
          serviceType: "windowtinting",
          package: pkg
        });
      });
    }
    if (body.extraService?.includes("ceramiccoating") && body.ceramiccoatingPackageType) {
      selectedServices.push({
        serviceType: "ceramiccoating",
        package: body.ceramiccoatingPackageType
      });
    }
    body.selectedServices = selectedServices;

    // ✅ Load env vars safely
    const from = (process.env.FROM_EMAIL ?? "onboarding@resend.dev").trim();
    const admin = (process.env.ADMIN_EMAIL ?? "nomanirshad0324@gmail.com").trim();

    // ✅ Send user confirmation email
    const userPromise = resend.emails.send({
      from,
      to: body.email.trim(),
      subject: "✅ Booking Confirmation - Local Auto Spa",
      html: getUserEmailTemplate(body),
    });

    // ✅ Send admin notification email
    const adminPromise = resend.emails.send({
      from,
      to: admin,
      subject: `📩 New Booking - ${body.firstName} ${body.lastName}`,
      html: getAdminEmailTemplate(body),
    });

    const [userResult, adminResult] = await Promise.all([userPromise, adminPromise]);

    // Send to external dashboard API for logging
    try {
      // Transform data to match the dashboard schema
      const dashboardData = {
        bookingId: `LAS-${Math.floor(Math.random() * 1000000) + 1}`, // Generate unique booking ID starting from LAS-1
        webName: "Local Auto Spa",
        formData: {
          vehicleBookings: body.selectedServices?.map((service, index) => ({
            id: `vehicle-${index + 1}`,
            serviceType: service.serviceType,
            variant: body.vehicleType || "none",
            mainService: service.serviceType,
            package: service.package,
            additionalServices: body.additionalServices || [],
            vehicleType: body.vehicleType || "none",
            vehicleMake: body.vehicleMake || "",
            vehicleModel: body.vehicleModel || "",
            vehicleYear: body.vehicleYear || "",
            vehicleColor: body.vehicleColor || "",
            vehicleLength: body.vehicleLength || null,
          })) || [],
          firstName: body.firstName,
          lastName: body.lastName,
          email: body.email,
          phone: body.phone || "",
          address: body.address || "",
          city: body.city || "",
          state: body.state || "",
          zip: body.zip || "",
          date: body.date,
          timeSlot: body.timeSlot || "",
          notes: body.notes || "",
        },
        totalPrice: body.totalPrice || 0,
        discountedPrice: body.promoCode ? (body.totalPrice || 0) * 0.9 : (body.totalPrice || 0), // Apply 10% discount if promo code is present
        discountApplied: !!body.promoCode,
        discountPercent: body.promoCode ? 10 : 0,
        promoCode: body.promoCode || null,
        submittedAt: new Date().toISOString(),
        vehicleCount: body.selectedServices?.length || 1,
        status: "pending",
      };

      const dashboardResponse = await fetch("https://car-detailling-dashboard.vercel.app/api/booking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dashboardData),
      });

      if (!dashboardResponse.ok) {
        console.error("Failed to send to dashboard:", await dashboardResponse.text());
        // Continue anyway, don't fail the request
      }
    } catch (error) {
      console.error("Error sending to dashboard:", error);
      // Continue anyway
    }

    return NextResponse.json({
      success: true,
      message: "Emails sent successfully.",
      results: { user: userResult, admin: adminResult },
    });
  } catch (error: any) {
    console.error("❌ Resend send error:", error);
    return NextResponse.json(
      { success: false, error: error.message ?? "Failed to send email." },
      { status: 500 }
    );
  }
}
