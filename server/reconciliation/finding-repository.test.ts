import { findingRepositoryContract } from "./finding-repository.contract";
import { InMemoryFindingRepository } from "./finding-repository";

findingRepositoryContract("in-memory", async () => new InMemoryFindingRepository());
