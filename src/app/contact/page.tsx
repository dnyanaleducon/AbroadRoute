import { Metadata } from 'next';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { Mail, Phone, MapPin } from 'lucide-react';
import { fetchSiteSettings } from '@/lib/siteContent';
import { show } from '@/components/tools/NotProvided';

export const metadata: Metadata = {
  title: "Contact Admissions Desk | AbroadRoute",
  description:
    "Contact AbroadRoute admissions desk. Connect with international education strategists for university shortlists, intake guidance, and visa support.",
};

export default async function ContactPage() {
  // Contact details are edited in Admin → Site Content → Site Settings
  const s = await fetchSiteSettings();
  return (
    <div className='min-h-screen bg-ink-50 flex flex-col justify-between'>
      <Header />
      <main className='flex-1 py-16 sm:py-20'>
        <div className='mx-auto max-w-5xl px-4 sm:px-6 lg:px-8'>
          <div className='text-center max-w-2xl mx-auto'>
            <h1 className='font-display text-4xl font-extrabold text-[#1D5A6C] sm:text-5xl'>
              Get in Touch with Admissions Desk
            </h1>
            <p className='mt-3 text-sm text-ink-600'>
              Have questions regarding upcoming intakes, university shortlisting, or institutional partnerships? Reach our central support desk.
            </p>
          </div>

          <div className='mt-12 grid grid-cols-1 gap-8 md:grid-cols-3'>
            <div className='rounded-2xl border border-ink-200 bg-white p-6 shadow-xs text-center'>
              <div className='mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-copper-50 text-[#D89A3E]'>
                <Mail className='h-6 w-6' />
              </div>
              <h3 className='mt-4 font-bold text-[#1D5A6C]'>Email Support</h3>
              <p className='mt-1 text-xs text-ink-500'>Inquiries & Grievances</p>
              {s.admissions_email ? (
                <a href={`mailto:${s.admissions_email}`} className='mt-3 block text-xs font-bold text-[#D89A3E] hover:underline'>
                  {s.admissions_email}
                </a>
              ) : (
                <p className='mt-3'>{show(null)}</p>
              )}
            </div>

            <div className='rounded-2xl border border-ink-200 bg-white p-6 shadow-xs text-center'>
              <div className='mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amethyst-50 text-amethyst-600'>
                <Phone className='h-6 w-6' />
              </div>
              <h3 className='mt-4 font-bold text-[#1D5A6C]'>Admissions Hotline</h3>
              <p className='mt-1 text-xs text-ink-500'>{show(s.support_hours)}</p>
              <p className='mt-3 text-xs font-bold text-[#1D5A6C]'>{show(s.support_phone)}</p>
            </div>

            <div className='rounded-2xl border border-ink-200 bg-white p-6 shadow-xs text-center'>
              <div className='mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-sage-50 text-sage-600'>
                <MapPin className='h-6 w-6' />
              </div>
              <h3 className='mt-4 font-bold text-[#1D5A6C]'>Corporate Office</h3>
              <p className='mt-1 text-xs text-ink-500'>{show(s.company_name)}</p>
              <p className='mt-3 text-xs text-ink-600'>{show(s.office_locations)}</p>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}