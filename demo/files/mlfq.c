#include "types.h"
#include "param.h"
#include "proc.h"

#define NQUEUE 3

static const int quantum[NQUEUE] = {8, 16, 32};

// Called on each timer interrupt for the running process.
int
mlfq_should_yield(struct proc *p)
{
  if(++p->ticks < quantum[p->level])
    return 0;
  p->ticks = 0;
  if(p->level < NQUEUE - 1)
    p->level++;
  return 1;
}
