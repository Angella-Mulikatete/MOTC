import { limitRepositoryContract } from "./limit-repository.contract";
import { InMemoryLimitRepository } from "./limit-repository";

limitRepositoryContract("in-memory", async () => new InMemoryLimitRepository());
