import type { Job } from "../jobs/parse";

/** `Job` as it comes back over JSON — Dates become ISO strings. */
export type JobDTO = {
  [K in keyof Job]: Job[K] extends Date | null ? string | null : Job[K];
};

export function parseClientJob(dto: JobDTO): Job {
  return {
    ...dto,
    dateAdded: dto.dateAdded ? new Date(dto.dateAdded) : null,
    appliedOn: dto.appliedOn ? new Date(dto.appliedOn) : null,
    emailedOn: dto.emailedOn ? new Date(dto.emailedOn) : null,
    repliedOn: dto.repliedOn ? new Date(dto.repliedOn) : null,
    followUpDue: dto.followUpDue ? new Date(dto.followUpDue) : null,
  };
}
