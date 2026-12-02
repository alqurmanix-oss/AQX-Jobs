import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ALLOWED_ORIGINS = new Set(["https://jobs.alqurmanix.com"]);

const headersFor = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://jobs.alqurmanix.com",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
});

function json(data: unknown, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headersFor(origin), "Content-Type": "application/json; charset=utf-8" },
  });
}

function cleanText(value: unknown, max = 5000): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

function validCountry(value: string | null): string | null {
  return value && /^[A-Z]{2}$/.test(value) ? value : null;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: headersFor(origin) });
  }

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return json({ error: "AQX Jobs backend is not configured." }, 503, origin);
  }

  const authorization = req.headers.get("Authorization");
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: authorization ? { Authorization: authorization } : {} },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const db = supabase.schema("jobs");
  const url = new URL(req.url);
  const requestedRoute = url.searchParams.get("route") ?? url.searchParams.get("action");
  const path = requestedRoute
    ? (requestedRoute.startsWith("/") ? requestedRoute : `/${requestedRoute}`)
    : (url.pathname.replace(/^\/functions\/v1\/aqx-jobs-api/, "") || "/");
  const segments = path.split("/").filter(Boolean);
  const validUuid = (value: unknown) => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);

  async function requireUser() {
    if (!authorization?.startsWith("Bearer ")) return { user: null, error: "Authentication required." };
    const token = authorization.slice(7);
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) return { user: null, error: "Invalid or expired AQX session." };
    return { user: data.user, error: null };
  }

  async function employerRole(employerId: string, userId: string): Promise<string | null> {
    const { data: owner } = await db.from("employers").select("id").eq("id", employerId).eq("owner_user_id", userId).maybeSingle();
    if (owner) return "owner";
    const { data: member } = await db.from("employer_members").select("member_role").eq("employer_id", employerId).eq("user_id", userId).maybeSingle();
    return member?.member_role ?? null;
  }
  const canRecruit = (role: string | null) => role === "owner" || role === "admin" || role === "recruiter";

  try {
    if (req.method === "GET" && path === "/health") {
      const { error } = await db.from("job_categories").select("id", { head: true, count: "exact" }).eq("is_active", true);
      if (error) return json({ status: "degraded", database: false }, 503, origin);
      return json({ status: "ok", service: "AQX Jobs API", database: true }, 200, origin);
    }

    if (req.method === "GET" && path === "/countries") {
      const { data, error } = await db.from("countries").select("country_code").eq("is_active", true).order("country_code");
      if (error) return json({ error: "Could not load country list." }, 500, origin);
      return json({ data: data ?? [], count: data?.length ?? 0 }, 200, origin);
    }

    if (req.method === "GET" && path === "/categories") {
      const { data, error } = await db.from("job_categories").select("id,slug,name,description,parent_id,sort_order").eq("is_active", true).order("sort_order");
      if (error) return json({ error: "Could not load job categories." }, 500, origin);
      return json({ data }, 200, origin);
    }

    if (req.method === "GET" && path === "/countries") {
      const { data, error } = await db.from("countries").select("country_code").eq("is_active", true).order("country_code");
      if (error) return json({ error: "Could not load country list." }, 500, origin);
      return json({ data: data ?? [], count: data?.length ?? 0 }, 200, origin);
    }

    if (req.method === "GET" && path === "/jobs/search") {
      const country = validCountry(url.searchParams.get("country"));
      const scope = url.searchParams.get("scope") === "global" ? "global" : "local";
      if (scope === "local" && !country) return json({ error: "A valid two-letter country code is required for local search. Use scope=global for worldwide results." }, 400, origin);
      const qText = cleanText(url.searchParams.get("q"), 100)?.replace(/[,%()]/g, " ") ?? null;
      const employmentType = cleanText(url.searchParams.get("employment_type"), 40);
      const workMode = cleanText(url.searchParams.get("work_mode"), 40);
      const visa = url.searchParams.get("visa_sponsorship");
      const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 20) || 20, 1), 50);
      const offset = Math.max(Number(url.searchParams.get("offset") ?? 0) || 0, 0);
      let query = db.from("public_job_search").select("*", { count: "exact" }).order("published_at", { ascending: false }).range(offset, offset + limit - 1);
      if (scope !== "global" && country) {
        query = query.or(`job_country_code.eq.${country},eligible_country_codes.cs.{"${country}"},remote_country_codes.cs.{"${country}"}`);
      }
      if (qText) query = query.ilike("title", `%${qText}%`);
      if (employmentType) query = query.eq("employment_type", employmentType);
      if (workMode) query = query.eq("work_mode", workMode);
      if (visa === "true") query = query.eq("visa_sponsorship", true);
      const { data, error, count } = await query;
      if (error) return json({ error: "Job search is temporarily unavailable." }, 500, origin);
      return json({ data: data ?? [], count: count ?? 0, limit, offset, scope, country }, 200, origin);
    }

    if (req.method === "GET" && path.startsWith("/jobs/")) {
      const id = path.split("/")[2];
      if (!/^[0-9a-f-]{36}$/i.test(id ?? "")) return json({ error: "Invalid job id." }, 400, origin);
      const { data: job, error } = await db.from("public_job_search").select("*").eq("job_id", id).maybeSingle();
      if (error) return json({ error: "Could not load this job." }, 500, origin);
      if (!job) return json({ error: "Job not found or no longer available." }, 404, origin);
      const { data: visaDetails } = await db.from("public_job_visa_details").select("destination_country_code,visa_sponsorship,visa_type,work_permit_support,relocation_support,family_sponsorship,official_information_url,verification_status,checked_at").eq("job_id", id).maybeSingle();
      return json({ data: { ...job, visa_details: visaDetails ?? null } }, 200, origin);
    }

    if (req.method === "GET" && path === "/candidate/profile") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const { data, error } = await db.from("candidate_profiles").select("*").eq("user_id", user.id).maybeSingle();
      if (error) return json({ error: "Could not load candidate profile." }, 500, origin);
      return json({ data }, 200, origin);
    }

    if (req.method === "PATCH" && segments[0] === "employers" && validUuid(segments[1])) {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const employerId = segments[1];
      const role = await employerRole(employerId, user.id);
      if (role !== "owner") return json({ error: "Only the employer owner can edit the legal company profile." }, 403, origin);
      const body = await req.json();
      const legalName = cleanText(body.legal_name, 200);
      const displayName = cleanText(body.display_name, 160);
      const countryCode = validCountry(typeof body.country_code === "string" ? body.country_code.toUpperCase() : null);
      if (!legalName || !displayName || !countryCode) return json({ error: "legal_name, display_name and a valid ISO country code are required." }, 400, origin);
      const { data, error } = await db.from("employers").update({
        legal_name: legalName, display_name: displayName, country_code: countryCode,
        city: cleanText(body.city, 120), industry: cleanText(body.industry, 120),
        description: cleanText(body.description, 3000), website_url: cleanText(body.website_url, 500),
        updated_at: new Date().toISOString(),
      }).eq("id", employerId).select("id,legal_name,display_name,country_code,city,industry,description,website_url,verification_status,updated_at").single();
      if (error) return json({ error: "Could not update employer profile." }, 400, origin);
      return json({ data }, 200, origin);
    }

    if (req.method === "GET" && path === "/employers/me") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const { data: memberships, error: memberError } = await db.from("employer_members").select("employer_id,member_role").eq("user_id", user.id);
      if (memberError) return json({ error: "Could not load employer memberships." }, 500, origin);
      const ids = [...new Set([...(memberships ?? []).map((m: {employer_id:string}) => m.employer_id)])];
      const { data: owned, error: ownedError } = await db.from("employers").select("id,legal_name,display_name,description,website_url,industry,company_size,country_code,city,verification_status,created_at,updated_at").eq("owner_user_id", user.id);
      if (ownedError) return json({ error: "Could not load employer profiles." }, 500, origin);
      const allIds = [...new Set([...ids, ...(owned ?? []).map((e: {id:string}) => e.id)])];
      if (!allIds.length) return json({ data: [] }, 200, origin);
      const { data, error } = await db.from("employers").select("id,legal_name,display_name,description,website_url,industry,company_size,country_code,city,verification_status,created_at,updated_at").in("id", allIds).order("created_at", { ascending: false });
      if (error) return json({ error: "Could not load employer profiles." }, 500, origin);
      return json({ data: data ?? [] }, 200, origin);
    }

    if (req.method === "GET" && path === "/employer/jobs") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const employerId = url.searchParams.get("employer_id");
      if (!validUuid(employerId)) return json({ error: "A valid employer_id is required." }, 400, origin);
      const role = await employerRole(employerId, user.id);
      if (!canRecruit(role)) return json({ error: "Your employer role does not allow access to recruitment records." }, 403, origin);
      const { data, error } = await db.from("job_posts").select("id,title,status,country_code,city,employment_type,work_mode,openings,published_at,created_at,updated_at").eq("employer_id", employerId).order("created_at", { ascending: false });
      if (error) return json({ error: "Could not load employer jobs." }, 500, origin);
      return json({ data: data ?? [] }, 200, origin);
    }

    if (req.method === "POST" && path === "/employers") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const body = await req.json();
      const legalName = cleanText(body.legal_name, 200);
      const displayName = cleanText(body.display_name, 160);
      const countryCode = validCountry(typeof body.country_code === "string" ? body.country_code.toUpperCase() : null);
      if (!legalName || !displayName || !countryCode) return json({ error: "legal_name, display_name and a valid ISO country code are required." }, 400, origin);
      const { data, error } = await db.from("employers").insert({
        owner_user_id: user.id, legal_name: legalName, display_name: displayName,
        country_code: countryCode, city: cleanText(body.city, 120),
        industry: cleanText(body.industry, 120), description: cleanText(body.description, 3000),
        website_url: cleanText(body.website_url, 500), verification_status: "pending",
      }).select("id,display_name,country_code,city,verification_status,created_at").single();
      if (error) return json({ error: "Could not create employer profile.", details: error.code === "23505" ? "An employer profile may already exist." : undefined }, 400, origin);
      return json({ data }, 201, origin);
    }

    if (req.method === "POST" && path === "/candidate/profile") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const body = await req.json();
      const payload = {
        user_id: user.id, headline: cleanText(body.headline, 180), summary: cleanText(body.summary, 3000),
        country_code: validCountry(typeof body.country_code === "string" ? body.country_code.toUpperCase() : null),
        city: cleanText(body.city, 120),
        employment_types: Array.isArray(body.employment_types) ? body.employment_types.filter((v: unknown) => typeof v === "string").slice(0, 8) : [],
        work_modes: Array.isArray(body.work_modes) ? body.work_modes.filter((v: unknown) => typeof v === "string").slice(0, 8) : [],
        experience_years: Number.isFinite(Number(body.experience_years)) ? Math.max(0, Math.min(60, Number(body.experience_years))) : null,
        visibility: body.visibility === "employers" ? "employers" : "private",
        desired_salary_min: body.desired_salary_min === "" || body.desired_salary_min == null ? null : (Number.isFinite(Number(body.desired_salary_min)) ? Math.max(0, Number(body.desired_salary_min)) : null),
        desired_salary_max: body.desired_salary_max === "" || body.desired_salary_max == null ? null : (Number.isFinite(Number(body.desired_salary_max)) ? Math.max(0, Number(body.desired_salary_max)) : null),
        salary_currency: cleanText(body.salary_currency, 3)?.toUpperCase() ?? null,
      };
      const { data: existing, error: findError } = await db.from("candidate_profiles").select("id").eq("user_id", user.id).maybeSingle();
      if (findError) return json({ error: "Could not load candidate profile." }, 500, origin);
      const result = existing
        ? await db.from("candidate_profiles").update(payload).eq("id", existing.id).select("*").single()
        : await db.from("candidate_profiles").insert(payload).select("*").single();
      if (result.error) return json({ error: "Could not save candidate profile." }, 400, origin);
      return json({ data: result.data }, existing ? 200 : 201, origin);
    }

    if (req.method === "POST" && segments[0] === "employers" && validUuid(segments[1]) && segments[2] === "verification" && segments[3] === "upload") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const employerId = segments[1];
      const { data: owner } = await db.from("employers").select("id").eq("id", employerId).eq("owner_user_id", user.id).maybeSingle();
      if (!owner) return json({ error: "Only the employer owner can upload verification evidence." }, 403, origin);
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return json({ error: "A verification document is required." }, 400, origin);
      if (file.size < 1 || file.size > 10 * 1024 * 1024) return json({ error: "Documents must be between 1 byte and 10 MiB." }, 400, origin);
      const allowedTypes = ["application/pdf", "image/jpeg", "image/png"];
      if (!allowedTypes.includes(file.type)) return json({ error: "Only PDF, JPG and PNG documents are accepted." }, 400, origin);
      const safeName = file.name.normalize("NFKC").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100) || "evidence";
      const storagePath = employerId + "/" + user.id + "/" + crypto.randomUUID() + "-" + safeName;
      const { error: uploadError } = await supabase.storage.from("aqx-jobs-verification").upload(storagePath, file, { contentType: file.type, upsert: false });
      if (uploadError) return json({ error: "Could not upload verification evidence to private storage." }, 400, origin);
      return json({ data: { storage_path: storagePath, file_name: safeName, file_size_bytes: file.size } }, 201, origin);
    }

    if (req.method === "GET" && segments[0] === "employers" && validUuid(segments[1]) && segments[2] === "verification") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const employerId = segments[1];
      const role = await employerRole(employerId, user.id);
      if (role !== "owner") return json({ error: "Only the employer owner can view verification submissions." }, 403, origin);
      const { data, error } = await db.from("employer_verification_submissions")
        .select("id,registration_country_code,registration_number,business_email,business_phone,website_domain,evidence_storage_paths,status,submitted_at,processed_at")
        .eq("employer_id", employerId).order("submitted_at", { ascending: false });
      if (error) return json({ error: "Could not load verification status." }, 500, origin);
      return json({ data: data ?? [] }, 200, origin);
    }

    if (req.method === "POST" && path.startsWith("/employers/") && path.endsWith("/verification")) {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const employerId = path.split("/")[2];
      if (!/^[0-9a-f-]{36}$/i.test(employerId ?? "")) return json({ error: "Invalid employer id." }, 400, origin);
      const body = await req.json();
      const registrationCountry = validCountry(typeof body.registration_country_code === "string" ? body.registration_country_code.toUpperCase() : null);
      if (!registrationCountry) return json({ error: "A valid registration_country_code is required." }, 400, origin);
      const ownerPathPrefix = `${employerId}/${user.id}/`;
      const paths = Array.isArray(body.evidence_storage_paths)
        ? body.evidence_storage_paths.filter((v: unknown) => typeof v === "string" && String(v).startsWith(ownerPathPrefix) && !String(v).includes("..") && !String(v).includes("://")).slice(0, 10)
        : [];
      const { data, error } = await db.from("employer_verification_submissions").insert({
        employer_id: employerId, submitted_by: user.id, registration_country_code: registrationCountry,
        registration_number: cleanText(body.registration_number, 120),
        business_email: cleanText(body.business_email, 180),
        business_phone: cleanText(body.business_phone, 40),
        website_domain: cleanText(body.website_domain, 180),
        evidence_storage_paths: paths,
      }).select("id,status,submitted_at").single();
      if (error) return json({ error: "Could not submit employer verification. Confirm that you own this employer profile." }, 400, origin);
      return json({ data }, 201, origin);
    }

    if (req.method === "POST" && path === "/jobs") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const body = await req.json();
      const title = cleanText(body.title, 180);
      const description = cleanText(body.description, 12000);
      const employerId = cleanText(body.employer_id, 36);
      if (!title || !description || !employerId) return json({ error: "employer_id, title and description are required." }, 400, origin);
      const role = await employerRole(employerId, user.id);
      if (!canRecruit(role)) return json({ error: "Your employer role does not allow creating jobs." }, 403, origin);
      const countryCode = validCountry(typeof body.country_code === "string" ? body.country_code.toUpperCase() : null);
      const { data, error } = await db.from("job_posts").insert({
        employer_id: employerId, created_by: user.id, category_id: body.category_id ?? null,
        title, description, responsibilities: cleanText(body.responsibilities, 6000),
        requirements: cleanText(body.requirements, 6000), benefits: cleanText(body.benefits, 4000),
        employment_type: cleanText(body.employment_type, 40) ?? "full_time",
        work_mode: cleanText(body.work_mode, 40) ?? "onsite",
        experience_level: cleanText(body.experience_level, 40), country_code: countryCode, city: cleanText(body.city, 120),
        salary_min: body.salary_min === null || body.salary_min === undefined || body.salary_min === "" ? null : (Number.isFinite(Number(body.salary_min)) ? Number(body.salary_min) : null),
        salary_max: body.salary_max === null || body.salary_max === undefined || body.salary_max === "" ? null : (Number.isFinite(Number(body.salary_max)) ? Number(body.salary_max) : null),
        salary_currency: cleanText(body.salary_currency, 3)?.toUpperCase() ?? null,
        salary_period: cleanText(body.salary_period, 30), openings: Math.max(1, Math.min(10000, Number(body.openings) || 1)),
        is_international: Boolean(body.is_international),
        eligible_country_codes: Array.isArray(body.eligible_country_codes) ? body.eligible_country_codes.filter((v: unknown) => typeof v === "string" && /^[A-Z]{2}$/.test(v)).slice(0, 249) : [],
        remote_country_codes: Array.isArray(body.remote_country_codes) ? body.remote_country_codes.filter((v: unknown) => typeof v === "string" && /^[A-Z]{2}$/.test(v)).slice(0, 249) : [],
        visa_sponsorship: Boolean(body.visa_sponsorship), visa_type: cleanText(body.visa_type, 100),
        relocation_support: Boolean(body.relocation_support),
        work_authorization_required: body.work_authorization_required !== false,
        languages_required: Array.isArray(body.languages_required) ? body.languages_required.slice(0, 20) : [],
        education_level: cleanText(body.education_level, 80),
        application_deadline: cleanText(body.application_deadline, 10),
        status: "draft",
      }).select("id,title,status,created_at").single();
      if (error) return json({ error: "Could not create job draft. Confirm that you manage this employer profile." }, 400, origin);
      if (countryCode && (Boolean(body.visa_sponsorship) || cleanText(body.visa_type, 100))) {
        const { error: visaError } = await db.from("job_visa_details").insert({
          job_id: data.id, destination_country_code: countryCode,
          visa_sponsorship: Boolean(body.visa_sponsorship), visa_type: cleanText(body.visa_type, 100),
          work_permit_support: Boolean(body.work_permit_support),
          relocation_support: Boolean(body.relocation_support),
          family_sponsorship: Boolean(body.family_sponsorship),
          employer_notes: cleanText(body.visa_notes, 2000),
          official_information_url: cleanText(body.official_visa_information_url, 500),
          verification_status: "unverified",
        });
        if (visaError) return json({ data, warning: "Job draft created, but visa details need to be saved again." }, 201, origin);
      }
      return json({ data }, 201, origin);
    }

    if (req.method === "PATCH" && /^\/jobs\/[0-9a-f-]{36}$/i.test(path)) {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const jobId = path.split("/")[2];
      const { data: job } = await db.from("job_posts").select("id,employer_id,status").eq("id", jobId).maybeSingle();
      if (!job) return json({ error: "Job not found." }, 404, origin);
      const role = await employerRole(job.employer_id, user.id);
      if (!canRecruit(role)) return json({ error: "Your employer role does not allow editing this job." }, 403, origin);
      const body = await req.json();
      const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (typeof body.title === "string") payload.title = cleanText(body.title, 180);
      if (typeof body.description === "string") payload.description = cleanText(body.description, 12000);
      if (typeof body.requirements === "string") payload.requirements = cleanText(body.requirements, 6000);
      if (typeof body.responsibilities === "string") payload.responsibilities = cleanText(body.responsibilities, 6000);
      if (typeof body.benefits === "string") payload.benefits = cleanText(body.benefits, 4000);
      if (typeof body.city === "string") payload.city = cleanText(body.city, 120);
      if (typeof body.country_code === "string") {
        const countryCode = validCountry(body.country_code.toUpperCase());
        if (!countryCode) return json({ error: "Invalid country code." }, 400, origin);
        payload.country_code = countryCode;
      }
      if (body.status !== undefined) {
        if (!["draft", "paused", "closed"].includes(body.status)) return json({ error: "Only draft, paused or closed status can be set here. Publishing uses the verification-gated publish action." }, 400, origin);
        if (job.status === "published" && body.status === "draft") return json({ error: "A published job cannot be reverted to draft." }, 409, origin);
        payload.status = body.status;
      }
      const { data, error } = await db.from("job_posts").update(payload).eq("id", jobId).select("id,title,status,updated_at").single();
      if (error) return json({ error: "Could not update this job." }, 400, origin);
      return json({ data }, 200, origin);
    }

    if (req.method === "POST" && /^\/jobs\/[0-9a-f-]{36}\/publish$/i.test(path)) {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const jobId = path.split("/")[2];
      const { data: job, error: jobError } = await db.from("job_posts").select("id,employer_id,title,description,country_code").eq("id", jobId).maybeSingle();
      if (!job) return json({ error: "Job not found or access denied." }, 404, origin);
      const role = await employerRole(job.employer_id, user.id);
      if (!canRecruit(role)) return json({ error: "Your employer role does not allow publishing jobs." }, 403, origin);
      if (jobError || !job) return json({ error: "Job not found or access denied." }, 404, origin);
      const { data: employer } = await db.from("employers").select("verification_status").eq("id", job.employer_id).maybeSingle();
      if (employer?.verification_status !== "verified") return json({ error: "Employer verification is required before publishing jobs." }, 403, origin);
      if (!job.title || !job.description || !job.country_code) return json({ error: "Complete the job title, description and work location before publishing." }, 400, origin);
      const { data, error } = await db.from("job_posts").update({ status: "published", published_at: new Date().toISOString() }).eq("id", jobId).select("id,title,status,published_at").single();
      if (error) return json({ error: "Could not publish job." }, 400, origin);
      return json({ data }, 200, origin);
    }

    if (req.method === "GET" && segments[0] === "resumes" && validUuid(segments[1]) && segments[2] === "download") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const { data: resume, error } = await db.from("resumes").select("id,title,storage_path,mime_type").eq("id", segments[1]).maybeSingle();
      if (error || !resume) return json({ error: "Resume not found or access denied." }, 404, origin);
      const { data: signed, error: signError } = await supabase.storage.from("aqx-jobs-resumes").createSignedUrl(String(resume.storage_path), 90);
      if (signError || !signed?.signedUrl) return json({ error: "Could not create a secure resume link." }, 500, origin);
      return json({ data: { id: resume.id, title: resume.title, signed_url: signed.signedUrl, expires_in: 90 } }, 200, origin);
    }

    if (req.method === "GET" && path === "/resumes") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const { data: candidate } = await db.from("candidate_profiles").select("id").eq("user_id", user.id).maybeSingle();
      if (!candidate) return json({ data: [] }, 200, origin);
      const { data, error } = await db.from("resumes").select("id,title,storage_path,mime_type,file_size_bytes,is_primary,created_at").eq("candidate_id", candidate.id).order("created_at", { ascending: false });
      if (error) return json({ error: "Could not load resumes." }, 500, origin);
      const rows = await Promise.all((data ?? []).map(async (item: Record<string, unknown>) => {
        const { data: signed } = await supabase.storage.from("aqx-jobs-resumes").createSignedUrl(String(item.storage_path), 60);
        return { ...item, signed_url: signed?.signedUrl ?? null };
      }));
      return json({ data: rows }, 200, origin);
    }

    if (req.method === "POST" && path === "/resumes/upload") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const { data: candidate } = await db.from("candidate_profiles").select("id").eq("user_id", user.id).maybeSingle();
      if (!candidate) return json({ error: "Create your candidate profile before uploading a resume." }, 409, origin);
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return json({ error: "A resume file is required." }, 400, origin);
      if (file.size < 1 || file.size > 10 * 1024 * 1024) return json({ error: "Resume files must be between 1 byte and 10 MiB." }, 400, origin);
      const allowedTypes = ["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
      if (!allowedTypes.includes(file.type)) return json({ error: "Only PDF, DOC and DOCX files are accepted." }, 400, origin);
      const safeName = file.name.normalize("NFKC").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100) || "resume";
      const storagePath = candidate.id + "/" + user.id + "/" + crypto.randomUUID() + "-" + safeName;
      const { error: uploadError } = await supabase.storage.from("aqx-jobs-resumes").upload(storagePath, file, { contentType: file.type, upsert: false });
      if (uploadError) return json({ error: "Could not upload the resume to private storage." }, 400, origin);
      const { data, error } = await db.from("resumes").insert({ candidate_id: candidate.id, title: cleanText(String(form.get("title") ?? ""), 160) ?? safeName, storage_path: storagePath, mime_type: file.type, file_size_bytes: file.size, is_primary: form.get("is_primary") === "true" }).select("id,title,mime_type,file_size_bytes,is_primary,created_at").single();
      if (error) {
        await supabase.storage.from("aqx-jobs-resumes").remove([storagePath]);
        return json({ error: "The file uploaded but its resume record could not be saved." }, 400, origin);
      }
      return json({ data }, 201, origin);
    }

    if (req.method === "POST" && path === "/resumes") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const body = await req.json();
      const { data: candidate, error: candidateError } = await db.from("candidate_profiles").select("id").eq("user_id", user.id).maybeSingle();
      if (candidateError || !candidate) return json({ error: "Create your candidate profile before adding a resume." }, 409, origin);
      const storagePath = cleanText(body.storage_path, 500);
      const expectedPrefix = `${candidate.id}/${user.id}/`;
      if (!storagePath || !storagePath.startsWith(expectedPrefix) || storagePath.includes("..") || storagePath.includes("://")) {
        return json({ error: "Resume path must be inside your private AQX Jobs folder." }, 400, origin);
      }
      const filename = storagePath.slice(expectedPrefix.length);
      if (!filename || filename.includes("/")) return json({ error: "Invalid resume filename." }, 400, origin);
      const { data: uploadedFiles, error: storageError } = await supabase.storage.from("aqx-jobs-resumes").list(`${candidate.id}/${user.id}`, { search: filename });
      if (storageError || !uploadedFiles?.some((file: { name: string }) => file.name === filename)) {
        return json({ error: "Upload the resume file before registering its metadata." }, 400, origin);
      }
      const uploaded = uploadedFiles.find((file: { name: string; metadata?: { mimetype?: string; size?: number } }) => file.name === filename);
      const mime = cleanText(body.mime_type, 120) ?? uploaded?.metadata?.mimetype ?? null;
      const size = Number(body.file_size_bytes ?? uploaded?.metadata?.size ?? 0);
      const allowedMime = ["application/pdf","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/rtf","text/plain"];
      if (!mime || !allowedMime.includes(mime) || !Number.isFinite(size) || size <= 0 || size > 10485760) {
        return json({ error: "Unsupported resume file type or size. Maximum size is 10 MB." }, 400, origin);
      }
      const { data, error } = await db.from("resumes").insert({
        candidate_id: candidate.id, title: cleanText(body.title, 120) ?? filename,
        storage_path: storagePath, mime_type: mime, file_size_bytes: size,
        is_primary: Boolean(body.is_primary), parsed_data: {},
      }).select("id,title,storage_path,mime_type,file_size_bytes,is_primary,created_at").single();
      if (error) return json({ error: "Could not register resume." }, 400, origin);
      return json({ data }, 201, origin);
    }


    if (req.method === "GET" && path === "/candidate/applications") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const { data: candidate } = await db.from("candidate_profiles").select("id").eq("user_id", user.id).maybeSingle();
      if (!candidate) return json({ data: [] }, 200, origin);
      const { data, error } = await db.from("job_applications")
        .select("id,job_id,resume_id,cover_letter,status,applied_at,updated_at,job_posts(id,title,city,country_code,employment_type,work_mode)")
        .eq("candidate_id", candidate.id).order("applied_at", { ascending: false });
      if (error) return json({ error: "Could not load your applications." }, 500, origin);
      return json({ data: data ?? [] }, 200, origin);
    }

    if (req.method === "GET" && path === "/employer/applications") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const employerId = url.searchParams.get("employer_id");
      if (!validUuid(employerId)) return json({ error: "A valid employer_id is required." }, 400, origin);
      const role = await employerRole(employerId, user.id);
      if (!canRecruit(role)) return json({ error: "Your employer role does not allow access to recruitment records." }, 403, origin);
      const { data: posts, error: postsError } = await db.from("job_posts").select("id").eq("employer_id", employerId);
      if (postsError) return json({ error: "Could not load employer jobs." }, 500, origin);
      const jobIds = (posts ?? []).map((p: {id:string}) => p.id);
      if (!jobIds.length) return json({ data: [] }, 200, origin);
      const { data, error } = await db.from("job_applications")
        .select("id,job_id,candidate_id,resume_id,cover_letter,status,applied_at,updated_at,job_posts(title,city,country_code),candidate_profiles(headline,summary,country_code,city,experience_years)")
        .in("job_id", jobIds).order("applied_at", { ascending: false });
      if (error) return json({ error: "Could not load applications." }, 500, origin);
      return json({ data: data ?? [] }, 200, origin);
    }

    if (req.method === "PATCH" && segments[0] === "applications" && validUuid(segments[1]) && segments[2] === "status") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const body = await req.json();
      const allowedStatuses = ["viewed","shortlisted","interview","offer","hired","rejected"];
      if (!allowedStatuses.includes(body.status)) return json({ error: "Invalid employer application status." }, 400, origin);
      const { data: application } = await db.from("job_applications").select("job_id").eq("id", segments[1]).maybeSingle();
      if (!application) return json({ error: "Application not found." }, 404, origin);
      const { data: job } = await db.from("job_posts").select("employer_id").eq("id", application.job_id).maybeSingle();
      if (!job) return json({ error: "Job not found." }, 404, origin);
      const role = await employerRole(job.employer_id, user.id);
      if (!canRecruit(role)) return json({ error: "Your employer role does not allow changing applicant status." }, 403, origin);
      const payload: Record<string, unknown> = { status: body.status, updated_at: new Date().toISOString() };
      if (typeof body.employer_notes === "string") payload.employer_notes = body.employer_notes.trim().slice(0, 3000);
      const { data, error } = await db.from("job_applications").update(payload).eq("id", segments[1])
        .select("id,job_id,status,employer_notes,updated_at").single();
      if (error) return json({ error: "Could not update application. Confirm employer access." }, 403, origin);
      return json({ data }, 200, origin);
    }

    if (req.method === "POST" && segments[0] === "applications" && validUuid(segments[1]) && segments[2] === "withdraw") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const { data, error } = await db.from("job_applications").update({ status: "withdrawn", updated_at: new Date().toISOString() })
        .eq("id", segments[1]).select("id,status,updated_at").single();
      if (error) return json({ error: "Could not withdraw this application." }, 403, origin);
      return json({ data }, 200, origin);
    }

    if (req.method === "GET" && path === "/candidate/skills") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const { data: candidate } = await db.from("candidate_profiles").select("id").eq("user_id", user.id).maybeSingle();
      if (!candidate) return json({ data: [] }, 200, origin);
      const { data, error } = await db.from("candidate_skills").select("id,skill_name,proficiency,years_experience,created_at").eq("candidate_id", candidate.id).order("skill_name");
      if (error) return json({ error: "Could not load candidate skills." }, 500, origin);
      return json({ data: data ?? [] }, 200, origin);
    }

    if (req.method === "POST" && path === "/candidate/skills") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const body = await req.json();
      const skillName = cleanText(body.skill_name, 100);
      if (!skillName) return json({ error: "skill_name is required." }, 400, origin);
      const { data: candidate } = await db.from("candidate_profiles").select("id").eq("user_id", user.id).maybeSingle();
      if (!candidate) return json({ error: "Create your candidate profile first." }, 409, origin);
      const { data, error } = await db.from("candidate_skills").upsert({
        candidate_id: candidate.id, skill_name: skillName,
        proficiency: ["beginner","intermediate","advanced","expert"].includes(body.proficiency) ? body.proficiency : null,
        years_experience: Number.isFinite(Number(body.years_experience)) ? Math.max(0, Math.min(60, Number(body.years_experience))) : null,
      }, { onConflict: "candidate_id,skill_name" }).select("id,skill_name,proficiency,years_experience").single();
      if (error) return json({ error: "Could not save skill." }, 400, origin);
      return json({ data }, 200, origin);
    }

    if (req.method === "GET" && path === "/candidate/work-authorizations") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const { data: candidate } = await db.from("candidate_profiles").select("id").eq("user_id", user.id).maybeSingle();
      if (!candidate) return json({ data: [] }, 200, origin);
      const { data, error } = await db.from("candidate_work_authorizations").select("id,country_code,authorization_status,willing_to_relocate,remote_work_eligible,permit_expiry,visibility").eq("candidate_id", candidate.id).order("country_code");
      if (error) return json({ error: "Could not load work authorizations." }, 500, origin);
      return json({ data: data ?? [] }, 200, origin);
    }

    if (req.method === "POST" && path === "/candidate/work-authorizations") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const body = await req.json();
      const countryCode = validCountry(typeof body.country_code === "string" ? body.country_code.toUpperCase() : null);
      const statuses = ["authorized","needs_sponsorship","not_authorized","unknown"];
      if (!countryCode || !statuses.includes(body.authorization_status)) return json({ error: "Valid country_code and authorization_status are required." }, 400, origin);
      const { data: candidate } = await db.from("candidate_profiles").select("id").eq("user_id", user.id).maybeSingle();
      if (!candidate) return json({ error: "Create your candidate profile first." }, 409, origin);
      const { data, error } = await db.from("candidate_work_authorizations").upsert({
        candidate_id: candidate.id, country_code: countryCode, authorization_status: body.authorization_status,
        willing_to_relocate: Boolean(body.willing_to_relocate), remote_work_eligible: Boolean(body.remote_work_eligible),
        permit_expiry: cleanText(body.permit_expiry, 10), visibility: body.visibility === "employers" ? "employers" : "private",
      }, { onConflict: "candidate_id,country_code" }).select("id,country_code,authorization_status,willing_to_relocate,remote_work_eligible,permit_expiry,visibility").single();
      if (error) return json({ error: "Could not save work authorization." }, 400, origin);
      return json({ data }, 200, origin);
    }

    if (req.method === "GET" && path === "/saved-jobs") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const { data, error } = await db.from("saved_jobs").select("job_id,created_at,job_posts(id,title,city,country_code,employment_type,work_mode,published_at)").eq("user_id", user.id).order("created_at", { ascending: false });
      if (error) return json({ error: "Could not load saved jobs." }, 500, origin);
      return json({ data: data ?? [] }, 200, origin);
    }

    if (req.method === "POST" && path === "/saved-jobs") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const body = await req.json();
      if (!validUuid(body.job_id)) return json({ error: "A valid job_id is required." }, 400, origin);
      const { data, error } = await db.from("saved_jobs").upsert({ user_id: user.id, job_id: body.job_id }, { onConflict: "user_id,job_id" }).select("job_id,created_at").single();
      if (error) return json({ error: "Could not save job." }, 400, origin);
      return json({ data }, 201, origin);
    }

    if (req.method === "DELETE" && segments[0] === "saved-jobs" && validUuid(segments[1])) {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const { error } = await db.from("saved_jobs").delete().eq("user_id", user.id).eq("job_id", segments[1]);
      if (error) return json({ error: "Could not remove saved job." }, 400, origin);
      return json({ success: true }, 200, origin);
    }

    if (req.method === "GET" && path === "/job-alerts") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const { data, error } = await db.from("job_alerts").select("id,keywords,category_id,country_code,employment_type,work_mode,is_active,created_at").eq("user_id", user.id).order("created_at", { ascending: false });
      if (error) return json({ error: "Could not load job alerts." }, 500, origin);
      return json({ data: data ?? [] }, 200, origin);
    }

    if (req.method === "POST" && path === "/job-alerts") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const body = await req.json();
      const countryCode = body.country_code ? validCountry(String(body.country_code).toUpperCase()) : null;
      if (body.country_code && !countryCode) return json({ error: "Invalid country code." }, 400, origin);
      const { data, error } = await db.from("job_alerts").insert({
        user_id: user.id, keywords: cleanText(body.keywords, 180), category_id: cleanText(body.category_id, 36),
        country_code: countryCode, employment_type: cleanText(body.employment_type, 40),
        work_mode: cleanText(body.work_mode, 40), is_active: body.is_active !== false,
      }).select("id,keywords,category_id,country_code,employment_type,work_mode,is_active,created_at").single();
      if (error) return json({ error: "Could not create job alert." }, 400, origin);
      return json({ data }, 201, origin);
    }

    if (req.method === "POST" && path === "/interviews") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const body = await req.json();
      const applicationId = cleanText(body.application_id, 36);
      const scheduledAt = cleanText(body.scheduled_at, 40);
      if (!validUuid(applicationId) || !scheduledAt || !Number.isFinite(Date.parse(scheduledAt))) return json({ error: "Valid application_id and scheduled_at are required." }, 400, origin);
      const type = ["online","phone","onsite"].includes(body.interview_type) ? body.interview_type : "online";
      const duration = Math.max(10, Math.min(480, Number(body.duration_minutes) || 30));
      const { data, error } = await db.from("interviews").insert({
        application_id: applicationId, scheduled_at: new Date(scheduledAt).toISOString(), duration_minutes: duration,
        interview_type: type, meeting_url: cleanText(body.meeting_url, 500), location: cleanText(body.location, 300),
        created_by: user.id, status: "scheduled",
      }).select("id,application_id,scheduled_at,duration_minutes,interview_type,meeting_url,location,status").single();
      if (error) return json({ error: "Could not schedule interview. Confirm recruiter access to the application." }, 403, origin);
      return json({ data }, 201, origin);
    }

    if (req.method === "GET" && path === "/interviews") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const { data, error } = await db.from("interviews").select("id,application_id,scheduled_at,duration_minutes,interview_type,meeting_url,location,status,created_at").order("scheduled_at", { ascending: true });
      if (error) return json({ error: "Could not load interviews." }, 500, origin);
      return json({ data: data ?? [] }, 200, origin);
    }

    if (req.method === "GET" && path === "/job-offers") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const { data, error } = await db.from("job_offers")
        .select("id,application_id,title,salary_amount,salary_currency,start_date,expires_at,terms,status,responded_at,created_at,job_applications(job_id,candidate_id,job_posts(title,city,country_code))")
        .order("created_at", { ascending: false });
      if (error) return json({ error: "Could not load job offers." }, 500, origin);
      return json({ data: data ?? [] }, 200, origin);
    }

    if (req.method === "POST" && path === "/job-offers") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const body = await req.json();
      const applicationId = cleanText(body.application_id, 36);
      const title = cleanText(body.title, 180);
      if (!validUuid(applicationId) || !title) return json({ error: "Valid application_id and title are required." }, 400, origin);
      const amount = body.salary_amount == null ? null : Number(body.salary_amount);
      if (amount !== null && (!Number.isFinite(amount) || amount < 0)) return json({ error: "Invalid salary amount." }, 400, origin);
      const { data, error } = await db.from("job_offers").insert({
        application_id: applicationId, offered_by: user.id, title, salary_amount: amount,
        salary_currency: cleanText(body.salary_currency, 3)?.toUpperCase(), start_date: cleanText(body.start_date, 10),
        expires_at: cleanText(body.expires_at, 40),
        terms: body.terms && typeof body.terms === "object" && !Array.isArray(body.terms) ? body.terms : {},
        status: "sent",
      }).select("id,application_id,title,salary_amount,salary_currency,start_date,expires_at,terms,status,created_at").single();
      if (error) return json({ error: "Could not create job offer. Confirm recruiter access and that no offer already exists." }, 403, origin);
      return json({ data }, 201, origin);
    }

    if (req.method === "PATCH" && segments[0] === "job-offers" && validUuid(segments[1]) && segments[2] === "respond") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const body = await req.json();
      if (!["accepted","declined"].includes(body.status)) return json({ error: "Offer response must be accepted or declined." }, 400, origin);
      const { data, error } = await db.from("job_offers").update({ status: body.status, responded_at: new Date().toISOString() })
        .eq("id", segments[1]).select("id,status,responded_at").single();
      if (error) return json({ error: "Could not respond to this offer." }, 403, origin);
      return json({ data }, 200, origin);
    }

    if (req.method === "POST" && path === "/applications") {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const body = await req.json();
      const jobId = cleanText(body.job_id, 36);
      if (!jobId || !/^[0-9a-f-]{36}$/i.test(jobId)) return json({ error: "A valid job_id is required." }, 400, origin);
      const { data: candidate, error: candidateError } = await db.from("candidate_profiles").select("id").eq("user_id", user.id).maybeSingle();
      if (candidateError || !candidate) return json({ error: "Create your candidate profile before applying." }, 409, origin);
      const { data: existing } = await db.from("job_applications").select("id").eq("job_id", jobId).eq("candidate_id", candidate.id).maybeSingle();
      if (existing) return json({ error: "You have already applied to this job." }, 409, origin);
      const resumeId = cleanText(body.resume_id, 36);
      if (resumeId) {
        const { data: resume } = await db.from("resumes").select("id").eq("id", resumeId).eq("candidate_id", candidate.id).maybeSingle();
        if (!resume) return json({ error: "The selected resume does not belong to your candidate profile." }, 403, origin);
      }
      const { data, error } = await db.from("job_applications").insert({
        job_id: jobId, candidate_id: candidate.id, resume_id: resumeId,
        cover_letter: cleanText(body.cover_letter, 6000), status: "submitted",
      }).select("id,job_id,status,applied_at").single();
      if (error) return json({ error: error.code === "23505" ? "You have already applied to this job." : "Could not submit application." }, 400, origin);
      return json({ data }, 201, origin);
    }

    if (req.method === "POST" && /^\/jobs\/[0-9a-f-]{36}\/report$/i.test(path)) {
      const { user, error: authError } = await requireUser();
      if (!user) return json({ error: authError }, 401, origin);
      const jobId = path.split("/")[2];
      const body = await req.json();
      const reportType = cleanText(body.report_type, 40);
      const allowed = ["fraud", "misleading", "discrimination", "duplicate", "expired", "unsafe_contact", "other"];
      if (!reportType || !allowed.includes(reportType)) return json({ error: "Invalid report type." }, 400, origin);
      const { data, error } = await db.from("job_reports").insert({ job_id: jobId, reporter_user_id: user.id, report_type: reportType, details: cleanText(body.details, 2000) }).select("id,status,created_at").single();
      if (error) return json({ error: "Could not submit report." }, 400, origin);
      return json({ data }, 201, origin);
    }

    return json({ error: "Route not found." }, 404, origin);
  } catch (_error) {
    return json({ error: "Unexpected AQX Jobs API error." }, 500, origin);
  }
});
