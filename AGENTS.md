# Foundit — Project Instructions

## Use installed skills
Use the relevant installed skills in `.agents/skills/` when performing their tasks:
- `frontend-design`: visual design, layouts, components, and responsive UI.
- `nextjs-react-typescript`: React, TypeScript, and Next.js implementation.
- `api-security-testing`: API security review and testing.
- `webapp-testing`: browser-based application testing.
- `accessibility`: WCAG accessibility and keyboard usability.
- `code-review`: review changes against project requirements and coding standards.

Read each relevant `SKILL.md` before using that skill. Follow its procedures where applicable. Do not assume a skill has run just because it is installed.

## Project goal
Build Foundit, a professional college lost-and-found web application. Treat the supplied reference image as the primary visual reference. Inspect existing files before changing the architecture or replacing working code.

## Design
- Clean white backgrounds, dark navy typography, bright blue primary actions, compact cards, neutral item-category icons, and mobile bottom navigation.
- Avoid generic AI dashboard aesthetics, unnecessary gradients, and excessive decoration.
- Mobile-first, responsive, accessible layouts.
- Consistent design tokens and reusable components.
- Implement real loading, empty, error, success, and validation states.

## Engineering
- Use TypeScript and React/Next.js where appropriate to the existing project.
- Preserve existing project conventions and package-manager choices.
- Keep components modular and maintainable.
- Validate inputs on the server as well as the client.
- No fake buttons, dead links, or pretend persistence.
- Keep secrets out of source control and document environment variables.

## Mandatory privacy and security
- Students must never receive original lost/found item photos. Show category icons or neutral placeholders instead.
- Original item photos are accessible only to authorized administrators.
- Optional claim evidence remains private and accessible only to authorized administrators and the permitted claimant.
- Enforce authentication, authorization, and image access on the server; UI hiding is not security.
- Never send ownership-verification answers or secret verification data to the browser.
- Verify claims server-side and protect endpoints against IDOR and unauthorized access.
- Keep item status separate from claim status.
- Never expose private evidence or sensitive data in API responses or logs.

## Development workflow
- Inspect relevant files before making changes and plan substantial work in stages.
- Test student and administrator journeys.
- Run available tests, type checks, lint checks, and production builds.
- Review changes for correctness, accessibility, security, and consistency with the reference.
- Report what was tested and identify incomplete functionality honestly.
