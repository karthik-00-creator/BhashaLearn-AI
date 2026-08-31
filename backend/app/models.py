
from pydantic import BaseModel, Field
from typing import List

class TranslateRequest(BaseModel):
    text: str = Field(min_length=1, max_length=5000)
    source_language: str = "English"
    target_language: str = "Telugu"
    simplify: bool = True

class TranslateResponse(BaseModel):
    original: str
    translated: str
    simplified: str
    source_language: str
    target_language: str
    confidence: float

class QuizRequest(BaseModel):
    lesson: str = Field(min_length=1, max_length=5000)
    language: str = "English"
    count: int = Field(default=5, ge=3, le=10)

class QuizQuestion(BaseModel):
    question: str
    options: List[str]
    answer: str
    explanation: str

class QuizResponse(BaseModel):
    questions: List[QuizQuestion]
    language: str

class TutorRequest(BaseModel):
    message: str = Field(min_length=1, max_length=3000)
    language: str = "English"
    grade: str = "Primary"

class TutorResponse(BaseModel):
    answer: str
    language: str
    follow_up: str

class LessonRequest(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    content: str = Field(min_length=1, max_length=10000)
    language: str = "English"

class LessonResponse(BaseModel):
    title: str
    summary: str
    key_points: List[str]
    vocabulary: List[str]
    learning_objective: str
    language: str

class RecommendationsRequest(BaseModel):
    subject: str = "Science"
