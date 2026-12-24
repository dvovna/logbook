// What a job ran into stays as it is: JobsService then ends the job, without a
// retry and without its onGiveUp.
export class NotRetriedError extends Error {}
