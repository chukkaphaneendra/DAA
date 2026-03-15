from pydantic import BaseModel, Field, model_validator
from typing import List, Literal, Optional


class RobotInput(BaseModel):
    x: int
    y: int


class SimulationRequest(BaseModel):
    run_name: str = Field(default="Robots Go Run", min_length=1, max_length=100)
    robots: List[RobotInput] = Field(..., min_length=1, max_length=50)
    strategy: Optional[Literal["canonical", "arrival", "best"]] = "best"

    @model_validator(mode="after")
    def validate_robots(self):
        seen = set()

        for robot in self.robots:
            if robot.x == 0 and robot.y == 0:
                raise ValueError("A robot cannot start at the packing station (0,0).")

            key = (robot.x, robot.y)
            if key in seen:
                raise ValueError(f"Duplicate robot start position found: {key}")
            seen.add(key)

        return self


class PathPointOut(BaseModel):
    x: int
    y: int


class RobotResultOut(BaseModel):
    robot_index: int
    start_x: int
    start_y: int
    launch_time: int
    arrival_time: int
    completion_time: int
    path_length: int
    path: List[PathPointOut]


class SimulationResponse(BaseModel):
    run_name: str
    strategy_used: str
    total_robots: int
    makespan: int
    robots: List[RobotResultOut]