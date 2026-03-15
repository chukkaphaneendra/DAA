from sqlalchemy.orm import Session
from app.models import SimulationRun, RobotResult, PathPoint


def create_simulation_run(db: Session, run_name: str, total_robots: int, makespan: int):
    run = SimulationRun(
        run_name=run_name,
        total_robots=total_robots,
        makespan=makespan
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return run


def create_robot_result(
    db: Session,
    run_id: int,
    robot_index: int,
    start_x: int,
    start_y: int,
    launch_time: int,
    arrival_time: int,
    completion_time: int,
    path_length: int
):
    robot = RobotResult(
        run_id=run_id,
        robot_index=robot_index,
        start_x=start_x,
        start_y=start_y,
        launch_time=launch_time,
        arrival_time=arrival_time,
        completion_time=completion_time,
        path_length=path_length
    )
    db.add(robot)
    db.commit()
    db.refresh(robot)
    return robot


def create_path_points(db: Session, robot_result_id: int, path: list):
    points = []
    for step_index, point in enumerate(path):
        pp = PathPoint(
            robot_result_id=robot_result_id,
            step_index=step_index,
            x=point["x"],
            y=point["y"]
        )
        db.add(pp)
        points.append(pp)

    db.commit()
    return points


def save_full_simulation(db: Session, run_name: str, result: dict):
    run = create_simulation_run(
        db=db,
        run_name=run_name,
        total_robots=result["total_robots"],
        makespan=result["makespan"]
    )

    for robot in result["robots"]:
        robot_row = create_robot_result(
            db=db,
            run_id=run.id,
            robot_index=robot["robot_index"],
            start_x=robot["start_x"],
            start_y=robot["start_y"],
            launch_time=robot["launch_time"],
            arrival_time=robot["arrival_time"],
            completion_time=robot["completion_time"],
            path_length=robot["path_length"]
        )

        create_path_points(
            db=db,
            robot_result_id=robot_row.id,
            path=robot["path"]
        )

    return run


def get_all_runs(db: Session):
    return db.query(SimulationRun).order_by(SimulationRun.id.desc()).all()


def get_run_by_id(db: Session, run_id: int):
    return db.query(SimulationRun).filter(SimulationRun.id == run_id).first()


def search_runs_by_name(db: Session, query: str):
    return (
        db.query(SimulationRun)
        .filter(SimulationRun.run_name.ilike(f"%{query}%"))
        .order_by(SimulationRun.id.desc())
        .all()
    )


def delete_run_by_id(db: Session, run_id: int):
    run = db.query(SimulationRun).filter(SimulationRun.id == run_id).first()
    if not run:
        return None

    db.delete(run)
    db.commit()
    return run