from sqlalchemy import Column, Integer, String, ForeignKey, DateTime
from sqlalchemy.orm import relationship
from datetime import datetime
from app.db import Base


class SimulationRun(Base):
    __tablename__ = "simulation_runs"

    id = Column(Integer, primary_key=True, index=True)
    run_name = Column(String(100), nullable=False, default="Robots Go Run")
    total_robots = Column(Integer, nullable=False)
    makespan = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    robots = relationship(
        "RobotResult",
        back_populates="run",
        cascade="all, delete-orphan"
    )


class RobotResult(Base):
    __tablename__ = "robot_results"

    id = Column(Integer, primary_key=True, index=True)
    run_id = Column(Integer, ForeignKey("simulation_runs.id"), nullable=False)
    robot_index = Column(Integer, nullable=False)
    start_x = Column(Integer, nullable=False)
    start_y = Column(Integer, nullable=False)
    launch_time = Column(Integer, nullable=False)
    arrival_time = Column(Integer, nullable=False)
    completion_time = Column(Integer, nullable=False)
    path_length = Column(Integer, nullable=False)

    run = relationship("SimulationRun", back_populates="robots")
    path_points = relationship(
        "PathPoint",
        back_populates="robot",
        cascade="all, delete-orphan"
    )


class PathPoint(Base):
    __tablename__ = "path_points"

    id = Column(Integer, primary_key=True, index=True)
    robot_result_id = Column(Integer, ForeignKey("robot_results.id"), nullable=False)
    step_index = Column(Integer, nullable=False)
    x = Column(Integer, nullable=False)
    y = Column(Integer, nullable=False)

    robot = relationship("RobotResult", back_populates="path_points")