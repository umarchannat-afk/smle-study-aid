# SMLE Study Aid - Comprehensive Claude Code Improvement Prompt

## Project Context
**SMLE Study Aid** helps medical students study for the Saudi Medical Licensing Exam. Students upload lecture files (PDF/PPTX/DOCX/images), and the AI generates:
- Slide-by-slide explanations
- MCQs (35 per full lecture)
- Clinical vignettes (8)
- Flashcards (30-40)
- 25 learning games/diagrams/activities
- Voice narration (EN/AR)
- AI tutor for questions

**User Reported Bugs:**
1. **"EXPLANATIONS ARE NOT BEING GENERATED"** - Some slides don't get explanations
2. **"UNDER EXPLAIN IN DEPTH NO IMAGES ARE THERE"** - Image search returns nothing
3. **Google Images not functional** - Requires configured engine ID

## Bug 1: Slide Explanations Not Generating

### Root Cause Analysis

**File:** `src/lib/ai/pipeline.ts` (the "slides" section, ~lines 440-520)

**Problem 1 - Chunk processing failure:**
The pipeline processes pages in chunks (size determined by `per = local ? 2 : 5`). For each chunk:
- It runs `askItems` to generate `PageExplanation` entries
- `askItems` has max 3 rounds of retry with quality model
- If all 3 rounds fail validation, it throws: `Slides still needing valid explanations: X,Y,Z`
- When this throws, **previously generated pages in that chunk are lost** because the error propagates up before `savePages()` accumulates them

**Problem 2 - `completeSlideRecall` limitations:**
In `src/lib/content/slide-notes.ts`, this function adds recall questions (Q&A cards) for each emphasized fact. It currently requires:
- Perfect coverage of emphasized phrases in the slide text
- Minimum 8-char difference between question and answer
- If these aren't met, it may skip adding recall questions entirely

**Problem 3 - `recallCoverageProblem` too strict:**
This validation function checks if all emphasized phrases have corresponding recall cards. It filters phrases by:
- Removing common stop words
- Checking word coverage ratios
- Returning error if any emphasized phrase isn't covered
- For sentences with many emphasized terms, this frequently fails

**Problem 4 - Prior explanation not properly recognized:**
The code checks for prior cached explanations:
```typescript
const prior = peek<z.infer<typeof PageExplanation>>("pages", `slide-${page.n}`) ??
  (pagesDoc.pages as z.infer<typeof PageExplanation>[] | undefined)?.find(item => item.n === page.n);
```
But `peek` checks a specific hash key, and if the mode/quality changed, it may not find the prior explanation, forcing regeneration that then fails validation.

### Required Fixes

**A. In `src/lib/ai/pipeline.ts` - slides section generation loop:**

1. **Accumulate generated pages across retry rounds:**
   - Before the 3-round loop, get already-accepted pages from previous rounds
   - After each round, merge new accepted pages with existing ones
   - Only throw error if new pages added < minimum required

2. **Fix chunk error handling:**
   ```typescript
   // Instead of:
   if (accepted.size < chunk.length) throw new Error(...)
   
   // Do:
   const missing = chunk.filter(page => !accepted.has(page.n));
   if (missing.length > 0) {
     // Save what we have and retry only missing pages
     pagesDoc.pages = [...pagesDoc.pages.filter(p => !accepted.has(p.n)), ...accepted].sort((a,b) => a.n-b.n);
     savePages();
     // Retry missing pages in next iteration or mark for review
   }
   ```

3. **Improve prior explanation matching:**
   - Primary match: page number
   - Secondary match: if page number matches but text differs slightly, still use prior as base
   - Always call `completeSlideRecall` on prior before deciding to regenerate

**B. In `src/lib/content/slide-notes.ts` - Fix `completeSlideRecall`:**

1. **Make recall question addition more lenient:**
   - Don't require perfect phrase coverage
   - Add recall questions for any emphasized term that appears in the slide text
   - Use fuzzy matching: if term appears anywhere in the source text, create a Q&A

2. **Fix the question generation logic:**
   ```typescript
   // Current: Skips if phrase not found or coverage insufficient
   // Fix: Always attempt to create a question, use fallback generation if needed
   
   // Instead of:
   if (!line) continue;
   
   // Do:
   // If line not found, generate a question from the emphasis phrase itself
   if (!line) {
     const question = `What does the slide say about ${phrase}?`;
     const answer = phrase;
     // Add with disclaimer if needed
   }
   ```

**C. In `src/lib/content/slide-notes.ts` - Fix `recallCoverageProblem`:**

1. **Relax the coverage check:**
   - Instead of requiring 100% coverage, require minimum coverage (e.g., 70-80%)
   - Give partial credit - report which phrases are covered vs missing
   - Don't return error that blocks entire page generation

2. **Improve the matching algorithm:**
   - Use substring matching more liberally
   - Consider stem words (remove plurals, suffixes)
   - Allow partial word matches

## Bug 2: No Images in "Explain why in depth"

### Root Cause Analysis

**File 1:** `src/lib/media/image-topic.ts`

**Problem:** The `imageTopic` function is extremely restrictive:

```typescript
const SIGNS = [
  "cherry red spot", "cotton wool spot", "koplik spot", // ... 40+ specific signs
];

export function imageTopic(source: string, emphasis: string[]) {
  // 1) Only checks emphasized terms against the SIGNS list
  // 2) If no emphasized term matches a SIGNS entry, returns ""
  // 3) If no topic returned, findTrustedMedicalImages gets empty query → no search
  
  // Most medical sentences DON'T contain these exact sign terms:
  // "Patient developed fever and rash" → no match
  // "Elevated bilirubin levels" → no match (unless "jaundice" emphasized)
}
```

**Result:** `imageTopic` returns empty string for ~80% of medical sentences → `findTrustedMedicalImages` gets empty query → returns [] → no images displayed.

**File 2:** `src/lib/media/trusted-image.ts`

**Problem:** The `findTrustedMedicalImages` function has strict validation:

1. **Wikimedia search requirements:**
   - Minimum dimensions: 600x360 pixels
   - Free license only (CC0, CC BY, CC BY-SA, etc.)
   - No watermarks, stock photos, Getty images, portraits
   - Must have description page on Wikimedia
   - Term matching: the first core token must appear in title/description

2. **Strict relevance scoring:**
   - Needs at least 2 of the first 3 core terms to match title/description
   - Filters out images where terms appear only in source/creator text
   - Diagrams get bonus points but still need term matches

**Result:** Even when `imageTopic` returns a topic, the Wikimedia search often finds 0 matching images due to these strict filters.

**File 3:** `src/components/lecture/tabs/GoogleImages.tsx`

**Problem:** Google Custom Search Engine requires `NEXT_PUBLIC_GOOGLE_IMAGE_ENGINE_ID`:

```typescript
const id = process.env.NEXT_PUBLIC_GOOGLE_IMAGE_ENGINE_ID;
// If not set, only shows: "More images on Google Images" text link
// No embedded search results appear
```

### Required Fixes

**A. In `src/lib/media/image-topic.ts` - Relax topic extraction:**

1. **Add general medical term fallback:**
   - After checking SIGNS, also check for general medical categories
   - If no SIGNS match, extract the main medical concept from the sentence
   - Example: "Patient has jaundice" → topic = "jaundice" (even though not in SIGNS list as exact match)
   - Example: "Patient developed pneumonia" → topic = "pneumonia"

2. **Extract topic from source sentence directly:**
   - If no SIGNS match in emphasis, use the first noun phrase from the source
   - Normalize and return it as the search topic
   - This ensures a topic is ALWAYS returned (or very close to it)

3. **New logic flow:**
   ```
   1. Check emphasized terms against SIGNS → if match, return that
   2. Check source sentence for any SIGNS terms → if match, return that
   3. Extract first meaningful noun phrase from source → return as topic
   4. If all else fails, return the normalized source text (trimmed)
   ```

**B. In `src/lib/media/trusted-image.ts` - Relax search validation:**

1. **Lower minimum dimensions:**
   - Current: 600x360
   - Fix: 400x240 (still decent quality for educational use)

2. **Be more flexible on license check:**
   - Allow CC BY-NC in addition to CC0/C BY/C BY-SA
   - For clearly medical/educational content, relax further

3. **Add Google Images fallback:**
   - After Wikimedia search returns 0 results, fall back to Google Images
   - Use the `GoogleImages` component or direct search link
   - Show both trusted (Wikimedia) and additional (Google) results

4. **Relax term matching requirements:**
   - Allow terms to match anywhere in the description, not just title
   - Lower the required match count from 2 to 1 for educational purposes
   - Allow partial term matches (stem words)

**C. In `src/components/lecture/tabs/GoogleImages.tsx` - Make it always show something:**

1. **Always show the Google Images link even without CSE ID:**
   ```typescript
   // Current: Shows embedded CSE only if ID set, otherwise just text link
   // Fix: Always show the "More images on Google Images" link
   // Optionally: Try to render CSE with a default/test ID for demo
   ```

2. **Add fallback text when no CSE ID:**
   - Show: "No custom search configured - showing Google Images link"
   - Provide the search URL that users can click

## Bug 3: Google Images Not Functional

### Root Cause
`NEXT_PUBLIC_GOOGLE_IMAGE_ENGINE_ID` is not set in `.env.example` or `.env.local`.

### Fix
1. **Add to `.env.example`:**
   ```
   # Google Custom Search Engine ID (optional - for demo without it, links work)
   NEXT_PUBLIC_GOOGLE_IMAGE_ENGINE_ID=
   ```
   And add instructions on how to get one from Google Cloud.

2. **Modify `GoogleImages` component to gracefully handle missing ID:**
   - If ID not set, still show the "More images on Google Images" text link
   - Add a notice: "Search images on Google (custom search not configured)"
   - Or better: implement a simple search URL construction without CSE embed

3. **Enhance the image search flow:**
   - Try Wikimedia trusted images first (attributed, free license)
   - If 0 results, show Google Images link as fallback
   - Display both sets of results when available

## Complete Code Changes Checklist

### 1. `src/lib/ai/pipeline.ts` - Slides section fixes:
- [ ] Accumulate generated pages across retry rounds in `askItems` loop
- [ ] Fix chunk error handling - save partial results before throwing
- [ ] Improve prior explanation matching (page number primary, text secondary)
- [ ] Add better error reporting showing which pages failed

### 2. `src/lib/content/slide-notes.ts` - Recall question fixes:
- [ ] Make `completeSlideRecall` add questions with fuzzy matching
- [ ] Don't require perfect phrase coverage
- [ ] Add fallback question generation when text not found
- [ ] Fix `recallCoverageProblem` to require 70-80% coverage, not 100%

### 3. `src/lib/media/image-topic.ts` - Topic extraction fixes:
- [ ] Add SIGNS term check first
- [ ] Add general medical term extraction from source
- [ ] Extract first noun phrase as fallback
- [ ] Always return a topic string (never empty)

### 4. `src/lib/media/trusted-image.ts` - Search relaxation:
- [ ] Lower min dimensions to 400x240
- [ ] Allow CC BY-NC license
- [ ] Add Google Images fallback after Wikimedia search
- [ ] Relax term matching (match anywhere in description, lower count)
- [ ] Add diagram detection bonus

### 5. `src/components/lecture/tabs/GoogleImages.tsx` - Graceful handling:
- [ ] Always show Google link even without CSE ID
- [ ] Add notice when CSE not configured
- [ ] Or: implement simple search URL without CSE embed

### 6. `.env.example` - Add configuration:
- [ ] `NEXT_PUBLIC_GOOGLE_IMAGE_ENGINE_ID=` with instructions
- [ ] Documentation on how to get Google CSE ID

### 7. Tests:
- [ ] Add regression tests for slide generation with partial coverage
- [ ] Test image search with sentences that have no SIGNS terms
- [ ] Test Google Images fallback when no CSE ID
- [ ] Test `completeSlideRecall` with various emphasis patterns

## Sample Prompt for Claude Code

Send this to Claude Code to implement the fixes:

```
You are improving SMLE Study Aid for a hackathon. Fix these bugs:

1. SLIDE EXPLANATIONS NOT GENERATING:
   - In src/lib/ai/pipeline.ts slides section: fix the chunk error handling so partial page generations are saved
   - Fix prior explanation matching to use page number as primary key
   - In src/lib/content/slide-notes.ts: make completeSlideRecall add recall questions with fuzzy matching, don't require perfect coverage
   - Fix recallCoverageProblem to require 70-80% coverage instead of 100%

2. NO IMAGES IN "EXPLAIN IN DEPTH":
   - In src/lib/media/image-topic.ts: relax to extract topics from general medical terms, not just curated SIGNS list
   - Always return a topic string (never empty) - use first noun phrase as fallback
   - In src/lib/media/trusted-image.ts: lower min dimensions to 400x240, allow CC BY-NC, add Google Images fallback after Wikimedia search, relax term matching

3. GOOGLE IMAGES NOT WORKING:
   - In src/components/lecture/tabs/GoogleImages.tsx: always show the "More images on Google Images" link even without NEXT_PUBLIC_GOOGLE_IMAGE_ENGINE_ID
   - Add fallback notice when CSE not configured
   - Add NEXT_PUBLIC_GOOGLE_IMAGE_ENGINE_ID to .env.example with setup instructions

Provide exact code changes with file paths, and write 3-5 test cases per fix to verify the repairs work.
```