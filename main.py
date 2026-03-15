from fastapi import FastAPI, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.orm import Session
from fastapi.middleware.cors import CORSMiddleware

from app.db import engine, get_db, Base
from app import models, crud
from app.schemas import SimulationRequest
from app.scheduler import schedule_robots

app = FastAPI(title="Robots Go API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

Base.metadata.create_all(bind=engine)


@app.get("/")
def root():
    return {"message": "Robots Go backend is running"}


@app.get("/test-db")
def test_db():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {"status": "success", "message": "Database connected successfully"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database connection failed: {str(e)}")


@app.post("/simulate")
def simulate(request: SimulationRequest, db: Session = Depends(get_db)):
    try:
        robot_inputs = [{"x": r.x, "y": r.y} for r in request.robots]
        result = schedule_robots(robot_inputs, strategy=request.strategy)

        saved_run = crud.save_full_simulation(
            db=db,
            run_name=request.run_name,
            result=result
        )

        return {
            "run_id": saved_run.id,
            "run_name": request.run_name,
            "strategy_used": result["strategy_used"],
            "total_robots": result["total_robots"],
            "makespan": result["makespan"],
            "robots": result["robots"]
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Simulation failed: {str(e)}")


@app.get("/runs")
def get_runs(db: Session = Depends(get_db)):
    try:
        runs = crud.get_all_runs(db)
        return [
            {
                "id": run.id,
                "run_name": run.run_name,
                "total_robots": run.total_robots,
                "makespan": run.makespan,
                "created_at": run.created_at
            }
            for run in runs
        ]
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load runs: {str(e)}")


@app.get("/runs/search")
def search_runs(q: str = Query(..., min_length=1), db: Session = Depends(get_db)):
    try:
        runs = crud.search_runs_by_name(db, q)
        return [
            {
                "id": run.id,
                "run_name": run.run_name,
                "total_robots": run.total_robots,
                "makespan": run.makespan,
                "created_at": run.created_at
            }
            for run in runs
        ]
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")


@app.get("/runs/{run_id}")
def get_run_details(run_id: int, db: Session = Depends(get_db)):
    try:
        run = crud.get_run_by_id(db, run_id)

        if not run:
            raise HTTPException(status_code=404, detail="Run not found")

        robots_output = []
        for robot in run.robots:
            sorted_points = sorted(robot.path_points, key=lambda p: p.step_index)

            robots_output.append({
                "robot_index": robot.robot_index,
                "start_x": robot.start_x,
                "start_y": robot.start_y,
                "launch_time": robot.launch_time,
                "arrival_time": robot.arrival_time,
                "completion_time": robot.completion_time,
                "path_length": robot.path_length,
                "path": [{"x": p.x, "y": p.y} for p in sorted_points]
            })

        return {
            "id": run.id,
            "run_name": run.run_name,
            "total_robots": run.total_robots,
            "makespan": run.makespan,
            "created_at": run.created_at,
            "strategy_used": "saved",
            "robots": robots_output
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load run details: {str(e)}")


@app.delete("/runs/{run_id}")
def delete_run(run_id: int, db: Session = Depends(get_db)):
    try:
        deleted = crud.delete_run_by_id(db, run_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="Run not found")

        return {"message": f"Run {run_id} deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Delete failed: {str(e)}")