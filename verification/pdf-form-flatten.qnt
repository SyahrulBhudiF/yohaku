// Bounded model of the gates and success contract in
// src/features/pdf-form-flatten/form.ts. PDF appearances and serialization are
// checked separately by tests/features/pdf-form-flatten/process.test.ts.
module pdf_form_flatten {
  type State = {
    isPdf: bool,
    withinByteLimit: bool,
    unlocked: bool,
    standardForm: bool,
    withinPageLimit: bool,
    withinFieldLimit: bool,
    hasFields: bool,
    inputPages: int,
    phase: str,
    outputFieldsPresent: bool,
    outputPages: int,
  }
  var s: State

  def accepted: bool = s.isPdf and s.withinByteLimit and s.unlocked and
    s.standardForm and s.withinPageLimit and s.withinFieldLimit and s.hasFields

  action init = {
    nondet isPdf = Set(true, false).oneOf()
    nondet withinByteLimit = Set(true, false).oneOf()
    nondet unlocked = Set(true, false).oneOf()
    nondet standardForm = Set(true, false).oneOf()
    nondet withinPageLimit = Set(true, false).oneOf()
    nondet withinFieldLimit = Set(true, false).oneOf()
    nondet hasFields = Set(true, false).oneOf()
    nondet inputPages = Set(1, 2, 3).oneOf()
    s' = {
      isPdf: isPdf,
      withinByteLimit: withinByteLimit,
      unlocked: unlocked,
      standardForm: standardForm,
      withinPageLimit: withinPageLimit,
      withinFieldLimit: withinFieldLimit,
      hasFields: hasFields,
      inputPages: inputPages,
      phase: "validate",
      outputFieldsPresent: true,
      outputPages: 0,
    }
  }

  action validate = all {
    s.phase == "validate",
    s' = s.with("phase", if (accepted) "ready" else "rejected"),
  }

  action flattenForms = all {
    s.phase == "ready",
    s' = s.with("phase", "complete")
      .with("outputFieldsPresent", false)
      .with("outputPages", s.inputPages),
  }

  action step = any {
    validate,
    flattenForms,
    all { s.phase == "rejected" or s.phase == "complete", s' = s },
  }

  val onlyAcceptedInputsComplete = s.phase != "complete" or accepted
  val completedFieldsRemoved = s.phase != "complete" or not(s.outputFieldsPresent)
  val pageCountPreserved = s.phase != "complete" or s.outputPages == s.inputPages
}
