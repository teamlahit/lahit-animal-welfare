'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ArrowLeft, ArrowRight, Loader2, PawPrint } from 'lucide-react';
import Link from 'next/link';

export default function AdoptionEnquiryForm() {
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm();

  async function submitEnquiry(data) {
    setSubmitting(true);
    setSubmitError('');

    try {
      const response = await fetch('/api/adoption-inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Could not send your adoption enquiry. Please try again.');
      }

      setSubmitted(true);
    } catch (error) {
      setSubmitError(error.message || 'Could not send your adoption enquiry. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <section role="status" className="rounded-[2rem] bg-white p-7 text-center shadow-sm sm:p-10">
        <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/8 text-primary">
          <PawPrint className="h-7 w-7" />
        </span>
        <h2 className="mt-5 text-2xl font-black tracking-[-0.04em] text-primary">Your enquiry has been sent</h2>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-primary/65">
          The LAHIT team will review what you’re looking for and contact you if a suitable animal becomes available.
        </p>
        <Link href="/#adoption" className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 font-bold text-white hover:bg-[#164a36]">
          Back to adoption <ArrowLeft className="h-4 w-4" />
        </Link>
      </section>
    );
  }

  return (
    <form onSubmit={handleSubmit(submitEnquiry)} className="rounded-[2rem] bg-white p-6 shadow-sm sm:p-9">
      {submitError && <div role="alert" className="alert alert-error mb-5 text-sm"><span>{submitError}</span></div>}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-primary">Your name</span>
          <input autoComplete="name" {...register('applicantName', { required: 'Please enter your name.' })} className="input input-bordered w-full" />
          {errors.applicantName && <span className="mt-1 block text-sm text-error">{errors.applicantName.message}</span>}
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-primary">Email</span>
          <input type="email" autoComplete="email" {...register('email', { required: 'Please enter your email address.' })} className="input input-bordered w-full" />
          {errors.email && <span className="mt-1 block text-sm text-error">{errors.email.message}</span>}
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-primary">Phone number</span>
          <input type="tel" autoComplete="tel" {...register('phone', { required: 'Please enter your phone number.' })} className="input input-bordered w-full" />
          {errors.phone && <span className="mt-1 block text-sm text-error">{errors.phone.message}</span>}
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-primary">City or location</span>
          <input autoComplete="address-level2" {...register('location', { required: 'Please enter your location.' })} className="input input-bordered w-full" />
          {errors.location && <span className="mt-1 block text-sm text-error">{errors.location.message}</span>}
        </label>

        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-sm font-semibold text-primary">Home type</span>
          <select defaultValue="" {...register('homeType', { required: 'Please choose your home type.' })} className="select select-bordered w-full">
            <option value="" disabled>Select your home type</option>
            {['Apartment', 'Independent house', 'Farm', 'Other'].map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
          {errors.homeType && <span className="mt-1 block text-sm text-error">{errors.homeType.message}</span>}
        </label>

        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-sm font-semibold text-primary">What kind of companion are you hoping to welcome?</span>
          <textarea
            rows={4}
            {...register('message', { required: 'Tell us a little about the animal you hope to adopt.' })}
            className="textarea textarea-bordered w-full"
            placeholder="For example, a calm adult dog or a cat comfortable in an apartment."
          />
          {errors.message && <span className="mt-1 block text-sm text-error">{errors.message.message}</span>}
        </label>

        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-sm font-semibold text-primary">Previous pet experience <span className="font-normal text-primary/45">(optional)</span></span>
          <textarea rows={2} {...register('experience')} className="textarea textarea-bordered w-full" />
        </label>
      </div>

      <p className="mt-5 text-xs leading-5 text-primary/50">
        LAHIT will use these details to review your adoption enquiry and contact you about next steps. See our <Link href="/privacy/" className="font-semibold underline underline-offset-2">Privacy Policy</Link>.
      </p>
      <button type="submit" disabled={submitting} className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 font-bold text-white transition-colors hover:bg-[#164a36] disabled:cursor-not-allowed disabled:opacity-60">
        {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
        {submitting ? 'Sending enquiry…' : 'Send adoption enquiry'}
      </button>
    </form>
  );
}
