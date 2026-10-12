export class PartialManagementSave extends Error {
  constructor(
    public record: any,
    message: string,
  ) {
    super(message);
  }
}
