import React, { useState } from 'react';
import { ArrowUpRight, Globe } from 'lucide-react';

interface InitiativeProject {
  id: string;
  name: string;
  url: string;
  displayUrl: string;
  logoSrc: string;
  accentRingClass: string;
  accentHoverBorderClass: string;
  accentActionClass: string;
}

const INITIATIVE_PROJECTS: InitiativeProject[] = [
  {
    id: 'rj-ramada-resort',
    name: 'RJ Ramada Resort',
    url: 'https://rj-ramada-resort.vercel.app/',
    displayUrl: 'rj-ramada-resort.vercel.app',
    logoSrc: '/assets/initiatives/rj-ramada-resort-logo.png',
    accentRingClass: 'focus-visible:ring-emerald-600/40',
    accentHoverBorderClass: 'hover:border-emerald-300/90',
    accentActionClass: 'bg-emerald-700 group-hover:bg-emerald-800 text-white',
  },
  {
    id: 'rj-mobile-shop',
    name: 'RJ Mobile Shop',
    url: 'https://rj-mobile-shop.vercel.app/',
    displayUrl: 'rj-mobile-shop.vercel.app',
    logoSrc: '/assets/initiatives/rj-mobile-shop-logo.png',
    accentRingClass: 'focus-visible:ring-sky-600/40',
    accentHoverBorderClass: 'hover:border-sky-300/90',
    accentActionClass: 'bg-sky-700 group-hover:bg-sky-800 text-white',
  },
];

function InitiativeCard({ project }: { project: InitiativeProject }) {
  const [imgError, setImgError] = useState(false);

  return (
    <a
      href={project.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open ${project.name} website`}
      className={`group flex flex-col overflow-hidden rounded-2xl bg-white border border-slate-200/90 shadow-xs hover:shadow-lg ${project.accentHoverBorderClass} transition-all duration-200 hover:-translate-y-0.5 focus:outline-hidden focus-visible:ring-2 ${project.accentRingClass} cursor-pointer`}
    >
      {/* Official Project Logo Showcase Stage */}
      <div className="relative h-44 sm:h-52 w-full bg-white flex items-center justify-center px-6 py-5 overflow-hidden">
        {!imgError ? (
          <img
            src={project.logoSrc}
            alt={`${project.name} Logo`}
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setImgError(true)}
            className="max-h-full max-w-full w-auto h-auto object-contain transition-transform duration-200 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-center px-4">
            <span className="text-xl font-black tracking-tight text-slate-900">
              {project.name}
            </span>
          </div>
        )}
      </div>

      {/* Footer Info & Interactive Affordance */}
      <div className="border-t border-slate-100 bg-slate-50/75 group-hover:bg-slate-50 px-4 py-3.5 sm:px-5 sm:py-4 flex items-center justify-between gap-3 transition-colors duration-200">
        <div className="min-w-0 flex-1">
          <h3 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight truncate">
            {project.name}
          </h3>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs sm:text-sm text-slate-500 min-w-0">
            <Globe className="w-3.5 h-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="truncate font-medium">{project.displayUrl}</span>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 shadow-2xs transition-all duration-200 ${project.accentActionClass}`}
        >
          <span>Visit Site</span>
          <ArrowUpRight
            className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            aria-hidden="true"
          />
        </span>
      </div>
    </a>
  );
}

export default function DigitalInitiativesSection() {
  return (
    <section
      aria-labelledby="our-success-digital-initiatives-heading"
      className="mb-6 sm:mb-8"
    >
      <div className="flex items-center justify-between gap-4 mb-4 sm:mb-5">
        <div>
          <h2
            id="our-success-digital-initiatives-heading"
            className="text-xl sm:text-2xl lg:text-[26px] font-black tracking-tight text-slate-900 leading-tight text-balance"
          >
            Our Success &amp; Digital Initiatives
          </h2>
          <div className="mt-2 h-1 w-14 rounded-full bg-gradient-to-r from-sky-600 to-slate-900" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 items-stretch">
        {INITIATIVE_PROJECTS.map((project) => (
          <InitiativeCard key={project.id} project={project} />
        ))}
      </div>
    </section>
  );
}
